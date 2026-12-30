import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { runCartography, type AgentOptions } from "./ai-client"

const encode = new TextEncoder()
const event = (chunk: object) => encode.encode("data: " + JSON.stringify(chunk) + "\n\n")
const delta = (value: object, finish_reason: string | null = null) => ({
  choices: [{ index: 0, delta: value, finish_reason }],
})
function stream(...chunks: object[]) {
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(event(chunk))
      controller.close()
    },
  }), { headers: { "content-type": "text/event-stream" } })
}
function options(controller = new AbortController()): AgentOptions {
  return {
    config: { model: "test", endpoint: "https://example.org", apiKey: "", protocol: "openai" },
    messages: [{ role: "user", content: "调整地图" }],
    signal: controller.signal, assertCurrent: vi.fn(), execute: vi.fn(), onMessage: vi.fn(),
  }
}
beforeAll(async () => {
  // Measure delivery of the first chunk independently of loading the SDK.
  await import("./ai-agent")
})
beforeEach(() => vi.stubGlobal("location", { origin: "https://editor.test" }))
afterEach(() => vi.unstubAllGlobals())

it("delivers text before the provider finishes and does not duplicate the final answer", async () => {
  let writer!: ReadableStreamDefaultController<Uint8Array>
  const response = new Response(new ReadableStream({
    start(controller) { writer = controller },
  }), { headers: { "content-type": "text/event-stream" } })
  const fetch = vi.fn().mockResolvedValue(response)
  vi.stubGlobal("fetch", fetch)
  const run = options()
  const task = runCartography(run)
  writer.enqueue(event(delta({ content: "道路" })))
  await vi.waitFor(() => expect(run.onMessage).toHaveBeenCalledWith("道路"))
  writer.enqueue(event(delta({ content: "已变绿" })))
  writer.enqueue(event(delta({}, "stop")))
  writer.close()
  await task
  expect(run.onMessage).toHaveBeenCalledTimes(2)
  expect(run.onMessage).toHaveBeenLastCalledWith("已变绿", true)
  expect(JSON.parse(fetch.mock.calls[0][1].body).stream).toBe(true)
})

it("assembles streamed arguments, serializes tool execution and returns screenshots after tool results", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(stream(
    delta({ tool_calls: [{ index: 0, id: "a", type: "function", function: { name: "map_search_layers", arguments: '{"query":' } }] }),
    delta({ tool_calls: [{ index: 0, function: { arguments: '"roads"}' } }] }),
    delta({ tool_calls: [{ index: 1, id: "b", type: "function", function: { name: "map_render_preview", arguments: "{}" } }] }),
    delta({}, "tool_calls"),
  )).mockResolvedValueOnce(stream(delta({ content: "完成" }), delta({}, "stop")))
  vi.stubGlobal("fetch", fetch)
  const order: string[] = []
  const run = options()
  run.execute = async (name, args) => {
    order.push(name)
    if (name === "map_search_layers") {
      await new Promise(resolve => setTimeout(resolve, 10))
      order.push(String(args.query))
      return { layers: [] }
    }
    return { images: [{ label: "截图", data: "data:image/png;base64,AAAA" }] }
  }
  await runCartography(run)
  expect(order).toEqual(["map_search_layers", "roads", "map_render_preview"])
  expect(fetch).toHaveBeenCalledTimes(2)
  const messages = JSON.parse(fetch.mock.calls[1][1].body).messages
  expect(messages.slice(-3).map((m: { role: string }) => m.role)).toEqual(["tool", "tool", "user"])
  expect(messages.at(-1).content[1].image_url.url).toBe("data:image/png;base64,AAAA")
  expect(run.onMessage).toHaveBeenCalledWith("完成")
})

it("halts the SDK loop and any queued tools when approval is declined", async () => {
  const fetch = vi.fn().mockResolvedValue(stream(
    delta({ tool_calls: [0, 1].map(index => ({
      index, id: String(index), type: "function", function: { name: "map_render_preview", arguments: "{}" },
    })) }), delta({}, "tool_calls"),
  ))
  vi.stubGlobal("fetch", fetch)
  const controller = new AbortController()
  const run = options(controller)
  run.execute = vi.fn(() => controller.abort())
  await expect(runCartography(run)).rejects.toMatchObject({ name: "AbortError" })
  expect(run.execute).toHaveBeenCalledOnce()
  expect(fetch).toHaveBeenCalledOnce()
})

it("streams Anthropic text deltas with the selected effort and output budget", async () => {
  const fetch = vi.fn().mockResolvedValue(stream(
    { type: "message_start", message: { id: "msg", type: "message", role: "assistant", model: "test",
      content: [], usage: { input_tokens: 10, output_tokens: 0 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    ...["已", "完成"].map(text => ({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } })),
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } },
    { type: "message_stop" },
  ))
  vi.stubGlobal("fetch", fetch)
  const run = options()
  run.config = { ...run.config, protocol: "anthropic", maxOutputTokens: 2048,
    reasoningLevels: [{ label: "高", value: "high" }], reasoningIndex: 0 }
  await runCartography(run)
  expect(run.onMessage).toHaveBeenCalledWith("已")
  expect(run.onMessage).toHaveBeenLastCalledWith("完成", true)
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
    stream: true, output_config: { effort: "high" }, max_tokens: 2048,
  })
})

it("compacts history between SDK steps without splitting the current tool exchange", async () => {
  const run = options()
  run.config.maxOutputTokens = 1024
  run.history = [{ role: "user", content: "旧指令".repeat(3000) }, { role: "assistant", content: "知道了" }]
  const { measure } = await import("./ai-context")
  const used = measure(run.config, [...run.history, ...run.messages]).used
  run.config.contextWindow = Math.ceil((used + 1000) / 0.8)
  run.execute = () => ({ data: "路".repeat(2000) })
  run.onCompacted = vi.fn()
  const fetch = vi.fn()
    .mockResolvedValueOnce(stream(delta({ tool_calls: [{
      index: 0, id: "query", type: "function", function: { name: "map_get_context", arguments: "{}" },
    }] }), delta({}, "tool_calls")))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: "旧摘要" } }] }))
    .mockResolvedValueOnce(stream(delta({ content: "完成" }), delta({}, "stop")))
  vi.stubGlobal("fetch", fetch)
  await runCartography(run)
  expect(run.onCompacted).toHaveBeenCalledOnce()
  expect(fetch.mock.calls[1][1].body).not.toContain("路路路")
  const final = JSON.parse(fetch.mock.calls[2][1].body)
  expect(final.messages[1].content).toContain("旧摘要")
  expect(final.messages.at(-2).tool_calls[0].id).toBe("query")
  expect(final.messages.at(-1)).toMatchObject({ role: "tool", tool_call_id: "query" })
})

it("does not execute an incomplete streamed tool call", async () => {
  const run = options()
  const fetch = vi.fn().mockResolvedValue(stream(
    delta({ tool_calls: [{ index: 0, id: "a", type: "function", function: { name: "map_apply_transaction", arguments: "{}" } }] }),
    delta({}, "length"),
  ))
  vi.stubGlobal("fetch", fetch)
  await expect(runCartography(run)).rejects.toThrow("截断")
  expect(fetch).toHaveBeenCalledOnce()
  expect(run.execute).not.toHaveBeenCalled()
})

function response(content: string) {
  return Response.json({ choices: [{ message: { content }, finish_reason: "stop" }] })
}
const plan = { title: "调整道路", summary: "增强对比", steps: [
  { title: "调整线色", layerIds: ["road"], change: "使用绿色" },
] }
const call = (id: string, name: string, args: object) => stream(delta({
  tool_calls: [{ index: 0, id, type: "function", function: { name, arguments: JSON.stringify(args) } }],
}), delta({}, "tool_calls"))

it("keeps history and images once across automatic steps and an approval pause", async () => {
  const run = options()
  run.history = [{ role: "user", content: "保留河流颜色" }, { role: "assistant", content: "好的" }]
  run.needsApproval = name => name === "map_render_preview"
  run.authorize = vi.fn(async () => {})
  const data = "data:image/png;base64," + "A".repeat(256 * 1024)
  run.execute = vi.fn(async name => name === "map_render_preview"
    ? { images: [{ label: "当前地图截图", data }] } : { valid: true })
  const fetch = vi.fn().mockResolvedValueOnce(call("read", "map_get_context", {}))
    .mockResolvedValueOnce(call("preview", "map_render_preview", {}))
    .mockResolvedValueOnce(call("check", "map_validate", {}))
    .mockResolvedValueOnce(response("完成"))
  vi.stubGlobal("fetch", fetch)
  await runCartography(run)
  expect(run.authorize).toHaveBeenCalledOnce()
  expect(run.execute).toHaveBeenCalledTimes(3)
  const bodies = fetch.mock.calls.map(([, init]) => init.body as string)
  expect(bodies).toHaveLength(4)
  for (const [index, body] of bodies.entries()) {
    expect(body.match(/保留河流颜色/g)).toHaveLength(1)
    expect(body.match(/调整地图/g)).toHaveLength(1)
    expect(body.split(data)).toHaveLength(index < 2 ? 1 : 2)
  }
  expect(JSON.parse(bodies[2]).messages.filter((m: { role: string }) => m.role === "tool"))
    .toMatchObject([{ tool_call_id: "read" }, { tool_call_id: "preview" }])
})

it("records provider usage, cached and reasoning tokens once per step", async () => {
  const run = options()
  const onReport = vi.fn()
  const fetch = vi.fn().mockResolvedValueOnce(stream(delta({ content: "完成" }), delta({}, "stop"), {
    choices: [], usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120,
      prompt_tokens_details: { cached_tokens: 40 }, completion_tokens_details: { reasoning_tokens: 8 } },
  }))
  vi.stubGlobal("fetch", fetch)
  await runCartography({ ...run, onReport })
  expect(JSON.parse(fetch.mock.calls[0][1].body).stream_options.include_usage).toBe(true)
  const report = onReport.mock.calls.at(-1)?.[0]
  expect(report.status).toBe("done")
  expect(report.steps).toHaveLength(1)
  expect(report.steps[0]).toMatchObject({
    totalTokens: 120, inputTokens: 100, outputTokens: 20, estimated: false, cachedInputTokens: 40, reasoningTokens: 8,
  })
  expect(report).not.toHaveProperty("cost")
  expect(JSON.stringify(report)).not.toContain("调整地图")
})

it.each([true, false])("isolates specialists and waits for a plan decision (%s)", async approved => {
  const run = options()
  const fetch = vi.fn().mockResolvedValueOnce(response("蓝绿协调"))
    .mockResolvedValueOnce(response("字号合适")).mockResolvedValueOnce(response("检查通过"))
    .mockResolvedValueOnce(response(JSON.stringify(plan))).mockResolvedValueOnce(response("执行完成"))
  vi.stubGlobal("fetch", fetch)
  const onReport = vi.fn()
  const onPlan = vi.fn(async () => {
    expect(fetch).toHaveBeenCalledTimes(4)
    expect(run.execute).not.toHaveBeenCalled()
    return approved
  })
  await runCartography({ ...run, onReport, onPlan, planMode: true, specialists: ["color", "labels", "check"] })
  expect(onPlan).toHaveBeenCalledWith(plan)
  const bodies = fetch.mock.calls.map(call => JSON.parse(call[1].body))
  expect(bodies.slice(0, 4).every(b => !b.tools)).toBe(true)
  expect(bodies[3].response_format.type).toBe("json_object")
  expect(JSON.stringify(bodies[3])).toContain("字号合适")
  expect(fetch).toHaveBeenCalledTimes(approved ? 5 : 4)
  if (approved) {
    expect(bodies[4].tools).toHaveLength(8)
    expect(JSON.stringify(bodies[4])).toContain("使用绿色")
  }
  const report = onReport.mock.calls.at(-1)?.[0]
  expect(report.plan).toEqual(plan)
  expect(report.status).toBe(approved ? "done" : "planned")
  expect(report.reviews).toHaveLength(3)
  expect(report.steps).toHaveLength(approved ? 5 : 4)
  expect(report.steps.every((s: { estimated: boolean }) => s.estimated)).toBe(true)
})

it("never starts editing if the plan schema is invalid", async () => {
  const run = options()
  const onPlan = vi.fn()
  const fetch = vi.fn().mockResolvedValueOnce(response('{"steps":[]}'))
  vi.stubGlobal("fetch", fetch)
  await expect(runCartography({ ...run, planMode: true, onPlan })).rejects.toThrow("有效的配图计划")
  expect(onPlan).not.toHaveBeenCalled()
  expect(run.execute).not.toHaveBeenCalled()
  expect(fetch).toHaveBeenCalledOnce()
})

it("stops before invoking a third identical tool", async () => {
  const run = options()
  run.execute = vi.fn(() => ({ layers: [] }))
  const fetch = vi.fn().mockImplementation(() => call(crypto.randomUUID(), "map_search_layers", { query: "water" }))
  vi.stubGlobal("fetch", fetch)
  await expect(runCartography(run)).rejects.toThrow("Repeated identical")
  expect(run.execute).toHaveBeenCalledTimes(2)
  expect(fetch).toHaveBeenCalledTimes(3)
})

it("stops after two consecutive failures to apply changes", async () => {
  const run = options()
  run.execute = vi.fn(() => { throw Error("样式校验失败") })
  const fetch = vi.fn().mockImplementation(() => call(crypto.randomUUID(), "map_apply_selection", {
    expectedRevision: 1, changes: {}, intentSummary: "修改道路",
  }))
  vi.stubGlobal("fetch", fetch)
  await expect(runCartography(run)).rejects.toThrow("Two consecutive style edits failed")
  expect(run.execute).toHaveBeenCalledTimes(2)
  expect(fetch).toHaveBeenCalledTimes(2)
})

it("stops before another request would exceed the built-in token limit", async () => {
  const run = options()
  const fetch = vi.fn().mockResolvedValueOnce(stream(
    delta({ tool_calls: [{
      index: 0, id: "x", type: "function", function: { name: "map_get_context", arguments: "{}" },
    }] }, "tool_calls"),
    { choices: [], usage: { prompt_tokens: 262000, completion_tokens: 100, total_tokens: 262100 } },
  ))
  vi.stubGlobal("fetch", fetch)
  run.execute = () => ({ layers: [] })
  await expect(runCartography(run)).rejects.toThrow("token limit")
  expect(fetch).toHaveBeenCalledOnce()
})

it("prunes older read pairs but preserves the latest calls and writes", async () => {
  const run = options()
  const fetch = vi.fn().mockResolvedValueOnce(call("old", "map_get_context", {}))
    .mockResolvedValueOnce(call("write", "map_apply_selection", { expectedRevision: 1, changes: {}, intentSummary: "调整" }))
    .mockResolvedValueOnce(call("new", "map_search_layers", { query: "river" }))
    .mockResolvedValueOnce(call("check", "map_validate", {})).mockResolvedValueOnce(response("完成"))
  vi.stubGlobal("fetch", fetch)
  run.execute = () => ({ valid: true })
  await runCartography(run)
  const messages = JSON.parse(fetch.mock.calls[4][1].body).messages
  expect(messages.filter((m: { role: string }) => m.role === "tool").map((m: { tool_call_id: string }) => m.tool_call_id))
    .toEqual(["write", "new", "check"])
  expect(JSON.stringify(messages)).not.toContain('"old"')
})

it("keeps later tools behind a pending approval, with no writes after cancellation", async () => {
  const controller = new AbortController()
  const run = options(controller)
  const fetch = vi.fn().mockResolvedValueOnce(stream(delta({ tool_calls: ["map_render_preview", "map_get_context"].map((name, index) => ({
    index, id: "t" + index, type: "function", function: { name, arguments: "{}" },
  })) }), delta({}, "tool_calls")))
  vi.stubGlobal("fetch", fetch)
  run.needsApproval = name => name === "map_render_preview"
  run.authorize = vi.fn(async () => controller.abort())
  await expect(runCartography(run)).rejects.toMatchObject({ name: "AbortError" })
  expect(run.authorize).toHaveBeenCalledOnce()
  expect(run.execute).not.toHaveBeenCalled()
  expect(fetch).toHaveBeenCalledOnce()
})

it("retains the 12-step cap across native approvals", async () => {
  const run = options()
  let turn = 0
  const fetch = vi.fn().mockImplementation(() => call(String(++turn), "map_search_layers", { offset: turn }))
  vi.stubGlobal("fetch", fetch)
  run.needsApproval = () => true
  run.authorize = vi.fn(async () => {})
  run.execute = vi.fn(() => ({ layers: [] }))
  await expect(runCartography(run)).rejects.toThrow("AI_ROUND_LIMIT")
  expect(fetch).toHaveBeenCalledTimes(12)
  expect(run.execute).toHaveBeenCalledTimes(11)
})
