// Adapted from Muse's ai-client. Keep tool calls local to each conversation turn.
import { z } from "zod"
import { MAX_IMAGES, type MapImage } from "./ai-map-runtime"

export type AIMessage = {
  role: "user" | "assistant" | "tool"
  content: string
  layerIds?: string[]
  calls?: { id: string; name: string; arguments: string }[]
  call_id?: string
  step?: { name: string; title: string; detail: string; error?: string }

  images?: MapImage[]
}

export type AIConfig = {
  protocol: "openai" | "anthropic"
  endpoint: string
  model: string
  apiKey: string
}

export function endpoint(config: AIConfig) {
  if (!config.endpoint.trim()) throw new Error("请先配置 AI 服务地址")
  const address = config.endpoint.trim()
  if (!/^(https?:\/\/|\/(?!\/))/i.test(address) || address.includes("\\")) {
    throw new Error("请填写完整的服务地址或以 / 开头的本站路径")
  }
  const url = new URL(address, location.origin)
  if (
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  ) {
    throw new Error("请使用 HTTPS 或本机服务地址，不要在地址中填写密钥或参数")
  }
  const base = url.href.replace(/\/+$/, "")
  const suffix = config.protocol === "anthropic" ? "/messages" : "/chat/completions"
  if (base.endsWith(suffix)) return base
  if (/\/(messages|chat\/completions)$/.test(base)) throw new Error("服务地址与所选类型不匹配")
  return base + (url.pathname === "/" ? "/v1" : "") + suffix
}

async function request(config: AIConfig, signal: AbortSignal, body: unknown) {
  const key = config.apiKey.trim()
  const headers = new Headers({ "Content-Type": "application/json" })
  if (config.protocol === "anthropic") {
    headers.set("anthropic-version", "2023-06-01")
    headers.set("anthropic-dangerous-direct-browser-access", "true")
    if (key) headers.set("x-api-key", key)
  } else if (key) headers.set("Authorization", "Bearer " + key)
  const response = await fetch(endpoint(config), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(100_000)]),
    redirect: "error",
    credentials: "omit",
    headers,
    method: "POST",
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error("AI 请求失败（HTTP " + response.status + "），请检查地址、权限和模型")
  return response.json()
}

const call = z.object({ id: z.string(), name: z.string(), arguments: z.string() })
const assistant = z.object({
  content: z.string().nullish(),
  calls: z.array(call).max(32).nullish(),
})

async function chat(
  config: AIConfig,
  messages: AIMessage[],

  signal: AbortSignal,
): Promise<AIMessage> {
  let raw
  const { compatibleRequest, anthropicRequest } = await import("./ai-compatible")
  signal.throwIfAborted()
  if (config.protocol === "anthropic") {
    const result = await request(config, signal, anthropicRequest(config.model, messages))
    const blocks = z
      .array(
        z.discriminatedUnion("type", [
          z.object({ type: z.literal("text"), text: z.string() }),
          z.object({
            type: z.literal("tool_use"),
            id: z.string(),
            name: z.string(),
            input: z.record(z.string(), z.unknown()),
          }),
        ]),
      )
      .parse(result.content)
    if (result.stop_reason === "max_tokens") throw new Error("模型输出已截断，请拆分配图要求后重试")
    raw = {
      content: blocks
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n"),
      calls: blocks
        .filter((b) => b.type === "tool_use")
        .map((b) => ({ id: b.id, name: b.name, arguments: JSON.stringify(b.input) })),
    }
  } else {
    const result = await request(config, signal, compatibleRequest(config.model, messages))
    const message = result.choices?.[0]?.message
    raw = {
      content: message?.content,
      calls: message?.tool_calls?.map((item: { id: string; function: object }) => ({
        ...item.function,
        id: item.id,
      })),
    }
  }
  const parsed = assistant.parse(raw)
  if (!parsed.content && !parsed.calls?.length)
    throw new Error("模型没有返回配图结果，请检查模型是否支持工具调用")
  return { role: "assistant", ...parsed, content: parsed.content ?? "", calls: parsed.calls ?? undefined }
}

export async function runCartography(options: {
  config: AIConfig
  messages: AIMessage[]
  signal: AbortSignal
  execute(name: string, args: Record<string, unknown>): unknown | Promise<unknown>
  onMessage(text: string): void
  onToolResult?(name: string, args: Record<string, unknown>, result: unknown): void
  assertCurrent(): void
}) {
  const messages = [...options.messages]
  // Keep tool rounds local to this run; later runs re-read the current draft.
  for (let round = 0; round < 12; round++) {
    options.signal.throwIfAborted()
    options.assertCurrent()
    // Retain only the latest images; old text stays useful without resending large PNGs.
    let retained = 0
    for (let i = messages.length - 1; i >= 0; i--) {
      const images = messages[i].images?.slice(-(MAX_IMAGES - retained || MAX_IMAGES)) ?? []
      messages[i] = { ...messages[i], images: retained >= MAX_IMAGES ? undefined : images }
      retained += images.length
    }
    if (
      messages.length > 72 ||
      new TextEncoder().encode(JSON.stringify(messages.map((message) => ({ ...message, images: undefined }))))
        .length >
        230 * 1024
    )
      throw new Error("AI_CONTEXT_LIMIT：本次配图上下文已满，已完成的草稿保留，请拆分要求继续")
    const message = await chat(options.config, messages, options.signal)
    options.signal.throwIfAborted()
    options.assertCurrent()
    messages.push(message)
    if (message.content) options.onMessage(message.content)
    if (!message.calls?.length) return
    const captures: MapImage[] = []
    for (const call of message.calls) {
      options.signal.throwIfAborted()
      options.assertCurrent()
      let result: unknown
      let input: Record<string, unknown> = {}
      try {
        const args = JSON.parse(call.arguments)
        if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("AI_INVALID_INPUT")
        input = args
        result = await options.execute(call.name, args)
        options.signal.throwIfAborted()
        options.assertCurrent()
        if (result && typeof result === "object" && "images" in result) {
          const { images, ...rest } = result as { images: MapImage[] }
          captures.push(...images)
          result = rest
        }
      } catch (error) {
        options.signal.throwIfAborted()
        options.assertCurrent()
        result = { error: error instanceof Error ? error.message : "AI_TOOL_FAILED" }
      }
      messages.push({ role: "tool", call_id: call.id, content: JSON.stringify(result) })
      options.onToolResult?.(call.name, input, result)
    }
    // All tool calls must be answered before adding a visual observation.
    if (captures.length)
      messages.push({
        role: "user",
        content: captures.map((i) => i.label).join("\n"),
        images: captures.slice(-MAX_IMAGES),
      })
  }
  throw new Error("AI_ROUND_LIMIT：已完成的修改保留在草稿中，请检查后继续")
}
