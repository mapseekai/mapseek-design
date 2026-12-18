// Adapted from Muse's ai-client. Keep tool calls local to each conversation turn.
import { z } from "zod"
import { MAX_IMAGES, type MapImage } from "./ai-map-runtime"

export type AIProfile = { id: string; name: string; model: string }
export type AIMessage = {
  role: "user" | "assistant" | "tool"
  content: string
  calls?: { id: string; name: string; arguments: string }[]
  call_id?: string
  continuation?: unknown
  images?: MapImage[]
}

export type AIConfig = {
  protocol: "muse" | "compatible"
  endpoint: string
  model: string
  apiKey: string
}

export function endpoint(config: AIConfig, path: "profiles" | "chat") {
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
  return config.protocol === "muse"
    ? base + "/" + path
    : base.endsWith("/chat/completions")
      ? base
      : base + "/chat/completions"
}

async function request(config: AIConfig, signal: AbortSignal, body?: unknown) {
  const response = await fetch(endpoint(config, body ? "chat" : "profiles"), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(100_000)]),
    redirect: "error",
    credentials: config.protocol === "muse" ? "same-origin" : "omit",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(config.apiKey.trim() ? { Authorization: "Bearer " + config.apiKey.trim() } : {}),
    },
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  })
  if (!response.ok) throw new Error("AI 请求失败（HTTP " + response.status + "），请检查地址、权限和模型")
  return response.json()
}

export async function profiles(config: AIConfig, signal: AbortSignal): Promise<AIProfile[]> {
  const result = await request(config, signal)
  return z.array(z.object({ id: z.string(), name: z.string(), model: z.string() })).parse(result.data)
}

const call = z.object({ id: z.string(), name: z.string(), arguments: z.string() })
const assistant = z.object({
  content: z.string().nullish(),
  calls: z.array(call).max(32).nullish(),
  continuation: z.unknown().optional(),
})

async function chat(
  config: AIConfig,
  messages: AIMessage[],
  context: string,
  signal: AbortSignal,
): Promise<AIMessage> {
  let raw
  if (config.protocol === "muse") {
    const result = await request(config, signal, {
      mode: "cartography",
      profile_id: config.model,
      messages,
      context,
    })
    raw = result.data?.message
  } else {
    const { compatibleRequest } = await import("./ai-compatible")
    signal.throwIfAborted()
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
  context: string
  execute(name: string, args: Record<string, unknown>): unknown | Promise<unknown>
  onMessage(text: string): void
  onToolResult?(name: string, failed: boolean): void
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
    const message = await chat(options.config, messages, options.context, options.signal)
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
      try {
        const args = JSON.parse(call.arguments)
        if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("AI_INVALID_INPUT")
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
      options.onToolResult?.(call.name, !!result && typeof result === "object" && "error" in result)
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
