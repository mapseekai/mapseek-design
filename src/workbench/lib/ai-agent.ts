import { createAnthropic } from "@ai-sdk/anthropic"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import {
  ToolLoopAgent, isStepCount, jsonSchema, smoothStream, pruneMessages, simulateStreamingMiddleware, tool, wrapLanguageModel,
  type JSONSchema7, type ModelMessage, type ToolSet,
} from "ai"
import { AIRequestError, defaultTokenLimits, endpoint, sendRequest, type AgentOptions } from "./ai-client"
import { prepareTask, repairCalls } from "./ai-planning"
import { estimateTokens, tokenUsage, trackRun, type Run } from "./ai-run"
import { record } from "./ai-style"
import { instructions, mapTools } from "./ai-compatible"
import { compactHistory, contextHistory, measure, modelMessages } from "./ai-context"
import { isImagePart, MAX_IMAGES, type MapImage } from "./ai-images"

const stepLimit = 12
const canRunTools = (reason: string) => reason === "stop" || reason === "tool-calls"

function languageModel({ config, signal }: AgentOptions, allowance: () => number) {
  const anthropic = config.protocol === "anthropic"
  const url = endpoint(config)
  const supportsStructuredOutputs = new URL(url).hostname === "api.openai.com"
  const baseURL = url.replace(/\/(messages|chat\/completions)$/, "")
  // Keep the editor's endpoint, key, timeout, redirect and credential policies for both providers.
  let buffered: Response | undefined
  const transport: typeof fetch = async (_, init) => {
    if (buffered) {
      const response = buffered
      buffered = undefined
      return response
    }
    const body = JSON.parse(String(init?.body))
    if (body.stream) body.max_tokens = Math.min(body.max_tokens ?? defaultTokenLimits.maxOutputTokens, allowance())
    const response = await sendRequest(config, init?.signal ? AbortSignal.any([signal, init.signal]) : signal, body)
    if (body.stream && response.headers.get("content-type")?.includes("application/json")) {
      // Some compatible servers ignore stream:true. Decode their existing response once, never repeat a POST.
      buffered = response
      throw Error("AI_BUFFERED_RESPONSE")
    }
    return response
  }
  const settings = { baseURL, apiKey: config.apiKey, fetch: transport }
  const model = anthropic
    ? createAnthropic(settings)(config.model)
    : createOpenAICompatible({
      ...settings, name: "mapseek", includeUsage: true,
      supportsStructuredOutputs,
    }).chatModel(config.model)
  const fallback = simulateStreamingMiddleware()
  return wrapLanguageModel({
    model,
    middleware: {
      specificationVersion: "v4",
      async transformParams({ params }) {
        // Compatible endpoints get JSON mode. Output.object still validates the plan locally.
        if (!anthropic && !supportsStructuredOutputs && params.responseFormat?.type === "json")
          return { ...params, responseFormat: { type: "json" } }
        return params
      },
      async wrapStream(args) {
        const response = await Promise.resolve(args.doStream()).catch(error => {
          signal.throwIfAborted()
          if (!buffered || !fallback.wrapStream) throw error
          return fallback.wrapStream(args)
        })
        // The SDK waits for the finish event before executing any calls in this step.
        let count = 0
        return {
          ...response,
          stream: response.stream.pipeThrough(new TransformStream({
            transform(part, controller) {
              if (part.type === "tool-call" && ++count > 32)
                throw Error("单轮地图工具调用超过 32 次，请拆分任务")
              if (part.type === "error") throw Error("模型流式响应异常，请检查服务和模型配置")
              controller.enqueue(part)
            },
          })),
        }
      },
    },
  })
}

function registry(options: AgentOptions, captures: Map<string, MapImage[]>, run: Run) {
  const tools: ToolSet = Object.create(null)
  for (const { function: fn } of mapTools(options.config.imageInput !== false)) {
    tools[fn.name] = tool({
      description: fn.description,
      inputSchema: jsonSchema<Record<string, unknown>>(fn.parameters as JSONSchema7, {
        validate(value) {
          try {
            const input = record(value)
            const schema = fn.parameters as JSONSchema7
            if (schema.required?.some(key => !(key in input)) ||
              Object.keys(input).some(key => schema.additionalProperties === false && !Object.hasOwn(schema.properties ?? {}, key)))
              throw Error("请检查必填参数和字段名称")
            options.validateInput?.(fn.name, input)
            return { success: true, value: input }
          } catch (error) {
            return { success: false, error: error instanceof Error ? error : Error("工具参数不正确") }
          }
        },
      }),
      async execute(input, { toolCallId }) {
        options.signal.throwIfAborted()
        options.assertCurrent()
        const started = performance.now()
        let result: unknown
        try {
          if (!run.allow(fn.name, input)) throw Error("已停止重复或超出限制的操作")
          result = await options.execute(fn.name, input, toolCallId)
          if (result && typeof result === "object" && "images" in result) {
            const { images, ...rest } = result as { images: MapImage[] }
            captures.set(toolCallId, images)
            result = rest
          }
        } catch (error) {
          result = { error: options.config.formatToolError?.(error) ??
            (error instanceof Error ? error.message : "AI_TOOL_FAILED") }
        }
        options.signal.throwIfAborted()
        options.assertCurrent()
        run.record(toolCallId, fn.name, result, started)
        options.onToolResult?.(fn.name, input, result)
        return result
      },
    })
  }
  return tools
}

// Insert observations only after every result for the matching assistant turn.
function withScreenshots(rounds: ModelMessage[], captures: Map<string, MapImage[]>) {
  const output: ModelMessage[] = []
  for (const message of rounds) {
    output.push(message)
    if (message.role !== "tool") continue
    const images = message.content.flatMap(part => part.type === "tool-result" ? captures.get(part.toolCallId) ?? [] : [])
    if (images.length) output.push(...modelMessages([{ role: "user", images, content: images.map(i => i.label).join("\n") }]))
  }
  return output
}

function prepareContext(options: AgentOptions, captures: Map<string, MapImage[]>, run: Run) {
  let history = options.history ?? []
  let prior = contextHistory(history)
  let skipCompression = false
  const { config, signal } = options
  return async (messages: ModelMessage[]) => {
    signal.throwIfAborted()
    options.assertCurrent()
    // Retain complete call/result pairs, draft writes and the latest observations.
    const rounds = withScreenshots(pruneMessages({
      messages,
      toolCalls: [{ type: "before-last-4-messages", tools: ["map_get_context", "map_search_layers", "map_query_features", "map_validate"] }],
    }), captures)
    const active = [...options.messages]
    let remaining = MAX_IMAGES
    for (const m of [...rounds].reverse()) {
      if (m.role !== "user" || typeof m.content === "string") continue
      m.content = [...m.content].reverse().filter(p => !isImagePart(p) || remaining-- > 0).reverse()
    }
    for (let i = active.length - 1; i >= 0; i--) {
      const images = remaining > 0 ? active[i].images?.slice(-remaining) : undefined
      active[i] = { ...active[i], images }
      remaining -= images?.length ?? 0
    }
    const serialized = JSON.stringify([...active, ...rounds], (key, value) =>
      key === "images" || isImagePart(value) ? undefined : value)
    if (active.length + rounds.length > 72 || new TextEncoder().encode(serialized).length > 230 * 1024)
      throw Error("AI_CONTEXT_LIMIT：本次配图上下文已满，已完成的草稿保留，请拆分要求继续")
    let usage = measure(config, [...prior, ...active], rounds)
    if (usage.pressure && !skipCompression && history.length && !history.at(-1)?.summary) {
      options.onCompacting?.()
      try {
        history = await compactHistory(config, history, active, signal, rounds, run)
      } catch (error) {
        signal.throwIfAborted()
        options.assertCurrent()
        if (usage.used + usage.reserve > usage.total || error instanceof AIRequestError) throw error
        skipCompression = true
        options.onCompressionSkipped?.()
      }
      signal.throwIfAborted()
      options.assertCurrent()
      if (!skipCompression) {
        prior = contextHistory(history)
        options.onCompacted?.(history)
        usage = measure(config, [...prior, ...active], rounds)
      }
    }
    while (usage.used + usage.reserve > usage.total) {
      const next = active.findIndex((m, i) => i > 0 && m.role === "user")
      if (next < 0) throw Error("预计超出上下文窗口，请精简输入或调整模型的 token 设置")
      active.splice(0, next)
      usage = measure(config, [...prior, ...active], rounds)
    }
    options.onUsage?.(usage.used)
    return { messages: [...modelMessages([...prior, ...active]), ...rounds], used: usage.used }
  }
}

async function executeTask(options: AgentOptions, run: Run) {
  const { config, signal } = options
  let allowance: number = defaultTokenLimits.maxOutputTokens
  const model = languageModel(options, () => allowance)
  const active = await prepareTask(options, model, run)
  if (!active) return
  const captures = new Map<string, MapImage[]>()
  const prepare = prepareContext({ ...options, messages: active }, captures, run)
  let defer = false
  let steps = 0
  let started = 0
  let input = 0
  const agent = new ToolLoopAgent({
    model,
    instructions,
    tools: registry(options, captures, run),
    toolCallConcurrency: 1,
    // Later calls in the same batch must not overtake a pending approval.
    toolApproval({ toolCall }) {
      defer ||= options.needsApproval?.(toolCall.toolName, record(toolCall.input)) ?? false
      return defer ? "user-approval" : undefined
    },
    stopWhen: [
      isStepCount(stepLimit),
      ({ steps: batch }) => steps >= stepLimit || run.stopped() || !canRunTools(batch[batch.length - 1].finishReason),
    ],
    maxRetries: 0,
    maxOutputTokens: config.maxOutputTokens ?? defaultTokenLimits.maxOutputTokens,
    async prepareStep({ initialMessages, responseMessages }) {
      defer = false
      run.check()
      // SDK 7 carries prepared messages forward. Rebuild from original turns to
      // insert the current history and screenshots exactly once on every step.
      const prepared = await prepare([...initialMessages.slice(active.length), ...responseMessages])
      input = prepared.used
      allowance = run.check(input)
      started = performance.now()
      return { messages: prepared.messages }
    },
    repairToolCall: repairCalls(options, model, run),
    telemetry: { recordInputs: false, recordOutputs: false },
    // Handle errors in the stream below, without logging raw provider responses.
    onError: () => {},
    onToolExecutionEnd({ toolCall, toolExecutionMs, toolOutput }) {
      const item = run.toolInfo(toolCall.toolCallId, toolCall.toolName)
      item.ms = Math.round(toolExecutionMs)
      if (toolOutput.type === "tool-error") item.status = "error"
    },
    onStepEnd(step) {
      const tools = step.toolCalls.map(call => {
        if (call.invalid) {
          const result = { error: "工具参数无效，未执行" }
          run.record(call.toolCallId, call.toolName, result, performance.now())
          options.onToolResult?.(call.toolName, {}, result)
        }
        return run.toolInfo(call.toolCallId, call.toolName)
      })
      const usage = tokenUsage(step.usage, input, estimateTokens([step.text, step.reasoningText, step.toolCalls]))
      run.add({
        main: true, label: "第 " + ++steps + " 轮", ms: Math.round(performance.now() - started), tools,
        failed: tools.some(t => t.status === "error") || ["error", "length"].includes(step.finishReason),
        ...usage,
      })
      if (!usage.estimated) options.onUsage?.(usage.totalTokens)
    },
  })
  let messages = modelMessages(active)
  while (steps < stepLimit) {
    run.check()
    const result = await agent.stream({
      messages, abortSignal: signal,
      experimental_transform: smoothStream({ delayInMs: 10, chunking: /^.{1,6}/su }),
    })
    const approvals: { approvalId: string; name: string; args: Record<string, unknown>; id: string }[] = []
    let hasText = false
    let calls = 0
    for await (const part of result.stream) {
      signal.throwIfAborted()
      switch (part.type) {
        case "start-step":
          hasText = false
          calls = 0
          break
        case "text-delta":
          if (part.text) {
            if (hasText) options.onMessage(part.text, true)
            else options.onMessage(part.text)
            hasText = true
          }
          break
        case "tool-call":
          calls++
          break
        case "tool-approval-request":
          approvals.push({
            approvalId: part.approvalId, name: part.toolCall.toolName,
            args: record(part.toolCall.input), id: part.toolCall.toolCallId,
          })
          break
        case "tool-output-denied":
          throw Error("操作未获批准，已停止执行")
        case "tool-error":
          options.assertCurrent()
          if (!part.dynamic) throw Error("地图工具执行失败，请检查参数后重试")
          break
        case "error":
          if (part.error instanceof Error && !part.error.name.startsWith("AI_")) throw part.error
          throw Error("模型请求失败，请检查模型配置和流式响应格式")
        case "finish-step":
          options.assertCurrent()
          if (part.finishReason === "length") throw Error("模型输出已截断，请提高最大输出 token 数")
          if (part.finishReason === "error") throw Error("模型流式响应中断，请重试")
          if (calls && !canRunTools(part.finishReason))
            throw Error("模型未完整返回工具调用，已停止执行")
          break
        default:
          break
      }
    }
    signal.throwIfAborted()
    options.assertCurrent()
    if (!calls) {
      if (!hasText) throw Error("模型没有返回配图结果，请检查模型是否支持工具调用")
      return
    }
    run.check()
    if (steps >= stepLimit) break
    if (!approvals.length) throw Error("模型未完整返回工具调用，已停止执行")
    // Only answer requests from this live stream. Stored chat records can never replay an approval.
    for (const { name, args, id } of approvals) {
      if (!options.authorize) throw Error("缺少地图操作审批")
      await options.authorize(name, args, id)
      run.check()
    }
    messages = [...messages, ...(await result.responseMessages), {
      role: "tool",
      content: approvals.map(({ approvalId }) => ({ type: "tool-approval-response", approvalId, approved: true })),
    }]
  }
  throw Error("AI_ROUND_LIMIT：已完成的修改保留在草稿中，请检查后继续")
}

export async function runAgent(options: AgentOptions) {
  const run = trackRun(options)
  try {
    await executeTask(options, run)
    if (run.report.status !== "planned") run.publish("done")
  } catch (error) {
    const stopped = options.signal.aborted
    const invalid = error instanceof Error && error.name === "AI_NoObjectGeneratedError"
    const reason = invalid ? "模型未返回有效的配图计划，未执行地图操作" :
      error instanceof AIRequestError ? "服务请求失败（HTTP " + error.status + "）" :
      run.report.status === "waiting" ? "计划未执行" : "本次配图未完成"
    run.publish(stopped ? "stopped" : "failed", stopped ? "操作已停止" : run.stopped() ? undefined : reason)
    if (invalid) throw Error(reason)
    throw error
  }
}
