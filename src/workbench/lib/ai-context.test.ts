import { afterEach, expect, it, vi } from "vitest"
import { compactHistory, contextHistory, measure, modelMessages } from "./ai-context"
import { runCartography, type AIMessage, type AIConfig } from "./ai-client"

const config: AIConfig = {
  model: "map", endpoint: "https://example.org", apiKey: "", protocol: "openai", maxOutputTokens: 1024,
}
const history: AIMessage[] = [
  { role: "user", content: "给道路调色".repeat(3000), layerIds: ["road"], images: [{ label: "map", data: "private-image" }] },
  { role: "tool", content: "private-result", step: { name: "map_apply_transaction", title: "修改", detail: "道路已改成黄色" } },
  { role: "assistant", content: "已完成" },
  { role: "user", content: "保留水面" }, { role: "assistant", content: "好的" },
  { role: "user", content: "调整标签" }, { role: "assistant", content: "进行中" },
]
const active: AIMessage[] = [{ role: "user", content: "继续" }]
function reply(content: string) {
  return Response.json({ choices: [{ message: { content } }] })
}
function setup() {
  vi.stubGlobal("location", { origin: "https://editor.test" })
  const fetch = vi.fn()
  vi.stubGlobal("fetch", fetch)
  return fetch
}
afterEach(() => vi.unstubAllGlobals())

it("compresses at 80%, keeps recent turns and excludes raw attachments and tool payloads", async () => {
  const fetch = setup().mockResolvedValueOnce(reply("道路已调色")).mockResolvedValueOnce(reply("完成"))
  const used = measure(config, [...contextHistory(history), ...active]).used
  const contextWindow = Math.floor(used / 0.8)
  const onCompacted = vi.fn()
  await runCartography({
    config: { ...config, contextWindow }, history, messages: active, onCompacted,
    signal: new AbortController().signal, onMessage: vi.fn(), assertCurrent: vi.fn(), execute: vi.fn(),
  })
  expect(fetch).toHaveBeenCalledTimes(2)
  const source = fetch.mock.calls[0][1].body
  expect(source).toContain("道路已改成黄色")
  expect(source).toContain("road")
  expect(source).not.toMatch(/private-|保留水面|调整标签|"tools"/)
  const next = fetch.mock.calls[1][1].body
  expect(next).toMatch(/道路已调色.*保留水面.*调整标签.*继续/)
  expect(next).not.toContain("给道路调色")
  expect(onCompacted.mock.calls[0][0][2].summary).toBe("道路已调色")
  expect(history[2].summary).toBeUndefined()
})

it("rolls an existing summary forward on Anthropic without replaying archived messages", async () => {
  const fetch = setup().mockResolvedValue(Response.json({ content: [{ type: "text", text: "新摘要" }] }))
  const prior = history.map((m, i) => i === 2 ? { ...m, summary: "原有摘要" } : m)
  const result = await compactHistory({ ...config, protocol: "anthropic" }, prior, [], new AbortController().signal)
  expect(fetch.mock.calls[0][1].body).toContain("原有摘要")
  expect(fetch.mock.calls[0][1].body).not.toContain("给道路调色")
  expect(result.filter(m => m.summary)).toHaveLength(1)
  expect(contextHistory(result)[0].content).toContain("新摘要")
})

it("preserves the transcript when a summary is empty or cancelled", async () => {
  const fetch = setup().mockResolvedValue(reply(""))
  const controller = new AbortController()
  await expect(compactHistory(config, history, [], controller.signal)).rejects.toThrow("complete summary")
  controller.abort()
  await expect(compactHistory(config, history, [], controller.signal)).rejects.toThrow()
  expect(fetch).toHaveBeenCalledOnce()
  expect(history.some(m => m.summary)).toBe(false)
})

it("continues with full history if automatic summarization returns empty and the request still fits", async () => {
  const fetch = setup().mockResolvedValueOnce(reply("")).mockResolvedValueOnce(reply("完成"))
  const used = measure(config, [...contextHistory(history), ...active]).used
  const onCompressionSkipped = vi.fn()
  await runCartography({
    config: { ...config, contextWindow: Math.floor(used / 0.8) }, history, messages: active,
    signal: new AbortController().signal, onMessage: vi.fn(), assertCurrent: vi.fn(), execute: vi.fn(),
    onCompressionSkipped,
  })
  expect(onCompressionSkipped).toHaveBeenCalledOnce()
  expect(fetch.mock.calls[1][1].body).toContain("给道路调色")
})

it("sends text references only to the model for the active and following turns", () => {
  const message: AIMessage = { role: "user", content: "调整", references: [{ name: "brief.md", text: "只调绿色" }] }
  const followUp = contextHistory([message])
  for (const turn of [[message], followUp]) {
    expect(modelMessages(turn)[0].content).toContain("只调绿色")
    expect(turn[0].content).toBe("调整")
  }
  expect(modelMessages(contextHistory([{ ...message, summary: "已调整" }]))[0].content).not.toContain("只调绿色")
})
