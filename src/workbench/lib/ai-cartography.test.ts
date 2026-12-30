import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cartographyTools, type ApprovalMode, type Cartography } from "./ai-cartography"
import { endpoint, runCartography, type AIConfig } from "./ai-client"

const config: AIConfig = { protocol: "openai", endpoint: "/v1", model: "test", apiKey: "" }
const edit = {
  expectedRevision: 1,
  intentSummary: "背景",
  transaction: {
    operations: [{ op: "setLayerProperties", layerId: "land", paint: { "background-color": "#112233" } }],
  },
}
function setup(mode?: ApprovalMode) {
  const apply = vi.fn(async () => ({ draftRevision: 2 }))
  let revision = 1
  const host: Cartography = {
    ready: true,
    map: null,
    apply,
    getSnapshot: () => ({
      revision,
      style: {
        id: "one",
        version: 8,
        sources: { roads: { type: "vector", url: "https://private.example" } },
        layers: [{ id: "land", type: "background" }],
      },
    }),
  }
  const controller = new AbortController()
  const approve = vi.fn(async () => true)
  const tools = cartographyTools(() => host, undefined, controller, approve, mode)
  const options = {
    ...tools,
    config,
    signal: controller.signal,

    onMessage: vi.fn(),
    messages: [{ role: "user" as const, content: "hi" }],
  }
  return { host, options, approve, apply, controller, change: () => revision++ }
}
describe("AI cartography", () => {
  beforeEach(() => {
    vi.stubGlobal("location", { origin: "https://editor.test" })
  })
  afterEach(() => vi.unstubAllGlobals())
  it("rejects insecure or ambiguous endpoints", () => {
    for (const address of ["http://example.com", "example.com/v1", "//example.com", "/v1?key=123"])
      expect(() => endpoint({ ...config, endpoint: address })).toThrow()
    expect(endpoint(config)).toBe("https://editor.test/v1/chat/completions")
  })
  it("uses Anthropic Messages with image blocks and grouped tool results", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          type: "message", stop_reason: "tool_use", usage: { input_tokens: 12, output_tokens: 4 },
          content: ["a", "b"].map((id) => ({ type: "tool_use", id, name: "map_get_context", input: {} })),
        }),
      )
      .mockResolvedValueOnce(Response.json({ type: "message", stop_reason: "end_turn", usage: { input_tokens: 21, output_tokens: 1 }, content: [{ type: "text", text: "ok" }] }))
    vi.stubGlobal("fetch", fetch)
    const { options } = setup()
    await runCartography({
      ...options,
      config: { ...config, protocol: "anthropic", apiKey: "sample" },
      messages: [
        { role: "user", content: "hi", images: [{ data: "data:image/png;base64,AAAA", label: "map" }] },
      ],
    })
    expect(fetch.mock.calls[0][0]).toBe("https://editor.test/v1/messages")
    const { body, headers } = fetch.mock.calls[1][1]
    expect(headers.get("x-api-key")).toBe("sample")
    expect(headers.has("authorization")).toBe(false)
    const input = JSON.parse(body)
    expect(input.max_tokens).toBe(4096)
    expect(input.tools[0].input_schema.type).toBe("object")
    expect(input.messages[0].content[1].source).toEqual({
      type: "base64",
      media_type: "image/png",
      data: "AAAA",
    })
    expect(input.messages[1].content[0].type).toBe("tool_use")
    expect(input.messages[2].content).toMatchObject([{ tool_use_id: "a" }, { tool_use_id: "b" }])
    expect(options.onMessage).toHaveBeenCalledWith("ok")
  })
  it("answers compatible tool calls without disclosing source URLs", async () => {
    const reply = (message: object) => Response.json({ choices: [{ message, finish_reason: "tool_calls" in message ? "tool_calls" : "stop" }] })
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        reply({
          content: null,
          tool_calls: [{ id: "a", function: { name: "map_get_context", arguments: "{}" } }],
        }),
      )
      .mockResolvedValueOnce(reply({ content: "ok" }))
    vi.stubGlobal("fetch", fetch)
    const { options } = setup()
    await runCartography(options)
    const body = JSON.parse(fetch.mock.calls[1][1].body)
    expect(body.max_tokens).toBe(4096)
    expect(body.tools).toHaveLength(8)
    expect(body.messages.at(-1)).toMatchObject({ role: "tool", tool_call_id: "a" })
    expect(body.messages.at(-1).content).not.toContain("private.example")
    expect(options.onMessage).toHaveBeenCalledWith("ok")
  })
  it.each(["assisted", "full"] as const)("automatically applies appearance changes in %s", async mode => {
    const { options, apply, approve } = setup(mode)
    await options.execute("map_apply_transaction", edit)
    expect(apply).toHaveBeenCalledOnce()
    expect(approve).not.toHaveBeenCalled()
  })

  it.each(["ask", "assisted", "full"] as const)("checks layer removal permissions in %s", async mode => {
    const { options, approve, apply } = setup(mode)
    await options.execute("map_apply_transaction", {
      ...edit, transaction: { operations: [{ op: "removeLayer", layerId: "land" }] },
    })
    expect(approve).toHaveBeenCalledTimes(mode === "full" ? 0 : 1)
    expect(apply).toHaveBeenCalledOnce()
  })

  it.each(["map_query_features", "map_render_preview"])("requires consent for %s in assisted mode", async name => {
    const { host, options, approve, controller } = setup("assisted")
    host.map = {} as NonNullable<Cartography["map"]>
    approve.mockResolvedValue(false)
    await expect(options.execute(name, {})).rejects.toThrow()
    expect(controller.signal.aborted).toBe(true)
  })

  it("queries only the requested map features and properties after approval", async () => {
    const { host, options, approve } = setup()
    const features = Array.from({ length: 51 }, (_, id) => ({
      type: "Feature", id, properties: { name: "滨江路", internal: "不发送" },
    }))
    const queryRenderedFeatures = vi.fn(() => features)
    const querySourceFeatures = vi.fn(() => features)
    host.map = { queryRenderedFeatures, querySourceFeatures } as unknown as NonNullable<Cartography["map"]>
    const rendered = await options.execute("map_query_features", {
      target: "rendered", layerIds: ["land"], geometry: { kind: "point", point: [22, 36] },
      propertyAllowlist: ["name"],
    })
    expect(queryRenderedFeatures).toHaveBeenCalledWith([22, 36], { layers: ["land"] })
    expect(rendered).toMatchObject({ returned: 50, truncated: true })
    expect(rendered.features[0].properties).toEqual({ name: "滨江路" })
    const source = await options.execute("map_query_features", {
      target: "source", sourceId: "roads", sourceLayer: "street", limit: 1, propertyAllowlist: ["name"],
    })
    expect(querySourceFeatures).toHaveBeenCalledWith("roads", { sourceLayer: "street" })
    expect(source).toMatchObject({ returned: 1, truncated: true })
    expect(source.features[0].properties).toEqual({ name: "滨江路" })
    expect(approve).toHaveBeenCalledTimes(2)
  })

  it.each(["decline", "change", "abort"])("prevents writes after %s during approval", async (action) => {
    const { options, apply, controller, change, approve } = setup()
    approve.mockImplementation(async () => {
      if (action === "change") change()
      if (action === "abort") controller.abort()
      return action !== "decline"
    })
    await expect(options.execute("map_apply_transaction", edit)).rejects.toThrow()
    expect(approve).toHaveBeenCalledOnce()
    expect(apply).not.toHaveBeenCalled()
  })
})

it("rejects malformed transactions even when the style alone is valid", async () => {
  const { options, apply } = setup()
  expect(await options.execute("map_validate", {})).toMatchObject({ valid: true })
  for (const transaction of [null, false, 0, {}, { operations: [] }]) {
    expect(() => options.validateInput("map_validate", { transaction })).toThrow()
    await expect(options.execute("map_validate", { transaction })).rejects.toThrow()
  }
  expect(apply).not.toHaveBeenCalled()
})

it.each(["map_query_features", "map_render_preview"])("requires separate consent for %s", async name => {
  const { options, host, approve, controller } = setup()
  const read = vi.fn()
  host.map = { queryRenderedFeatures: read, getCanvas: read } as unknown as Cartography["map"]
  approve.mockResolvedValueOnce(false)
  await expect(options.execute(name, {})).rejects.toThrow()
  expect(approve).toHaveBeenCalledOnce()
  expect(controller.signal.aborted).toBe(true)
  expect(read).not.toHaveBeenCalled()
})

describe("SDK tool approval and repair", () => {
  beforeEach(() => vi.stubGlobal("location", { origin: "https://editor.test" }))
  afterEach(() => vi.unstubAllGlobals())
  const reply = (content: string) => Response.json({ choices: [{ message: { content }, finish_reason: "stop" }] })
  function proposed(args: object, id = "edit") {
    return Response.json({ choices: [{
      message: { content: null, tool_calls: [{ id, type: "function",
        function: { name: "map_apply_transaction", arguments: JSON.stringify(args) } }] },
      finish_reason: "tool_calls",
    }] })
  }
  it.each(["ask", "assisted", "full"] as const)("executes a validated edit once in %s", async mode => {
    const { options, apply, approve, change } = setup(mode)
    apply.mockImplementation(async () => { change(); return { draftRevision: 2 } })
    const fetch = vi.fn().mockResolvedValueOnce(proposed(edit)).mockResolvedValueOnce(reply("已更新"))
    vi.stubGlobal("fetch", fetch)
    const onReport = vi.fn()
    await runCartography({ ...options, onReport })
    expect(approve).toHaveBeenCalledTimes(mode === "ask" ? 1 : 0)
    expect(apply).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledTimes(2)
    const messages = JSON.parse(fetch.mock.calls[1][1].body).messages
    expect(messages.map((m: { role: string }) => m.role)).toEqual(["system", "user", "assistant", "tool"])
    expect(messages.at(-1).tool_call_id).toBe("edit")
    expect(onReport.mock.calls.at(-1)?.[0].steps[0].tools).toMatchObject([{ status: "ok" }])
  })
  it.each(["deny", "stale"])("does not resume after %s", async action => {
    const { options, apply, approve, change } = setup()
    approve.mockImplementation(async () => {
      if (action === "stale") change()
      return action !== "deny"
    })
    const fetch = vi.fn().mockResolvedValueOnce(proposed(edit))
    vi.stubGlobal("fetch", fetch)
    await expect(runCartography(options)).rejects.toThrow()
    expect(approve).toHaveBeenCalledOnce()
    expect(apply).not.toHaveBeenCalled()
    expect(fetch).toHaveBeenCalledOnce()
  })
  it("repairs an invalid paint value, validates again and asks before applying", async () => {
    const { options, apply, approve, change } = setup()
    apply.mockImplementation(async () => { change(); return { draftRevision: 2 } })
    const invalid = structuredClone(edit)
    invalid.transaction.operations[0].paint["background-color"] = "bad-color"
    const fetch = vi.fn().mockResolvedValueOnce(proposed(invalid))
      .mockResolvedValueOnce(reply(JSON.stringify(edit))).mockResolvedValueOnce(reply("完成"))
    vi.stubGlobal("fetch", fetch)
    await runCartography(options)
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(fetch.mock.calls[1][1].body).toContain("bad-color")
    expect(approve).toHaveBeenCalledOnce()
    expect(approve.mock.calls[0]).toContainEqual(expect.stringContaining("#112233"))
    expect(apply).toHaveBeenCalledOnce()
  })

  it("blocks writes outside the confirmed plan even with full access", async () => {
    const { options, apply } = setup("full")
    options.restrictPlan({ title: "水系", summary: "只调水面", steps: [
      { title: "河流", layerIds: ["water"], change: "蓝色" },
    ] })
    await expect(options.execute("map_apply_transaction", edit)).rejects.toThrow("approved plan's layer scope")
    expect(apply).not.toHaveBeenCalled()
  })

  it("rejects a repair that changes the reviewed revision", async () => {
    const { options, apply, approve } = setup()
    const invalid = structuredClone(edit)
    invalid.transaction.operations[0].paint["background-color"] = "bad-color"
    const fetch = vi.fn().mockResolvedValueOnce(proposed(invalid))
      .mockResolvedValueOnce(reply(JSON.stringify({ ...edit, expectedRevision: 4 })))
      .mockResolvedValueOnce(reply("未应用修改"))
    vi.stubGlobal("fetch", fetch)
    await runCartography(options)
    expect(approve).not.toHaveBeenCalled()
    expect(apply).not.toHaveBeenCalled()
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it("keeps tool calls paired across multiple native pauses without duplicating earlier turns", async () => {
    const { options, apply, approve, change } = setup()
    let nextRevision = 1
    apply.mockImplementation(async () => { change(); return { draftRevision: ++nextRevision } })
    const next = { ...edit, expectedRevision: 2 }
    const fetch = vi.fn()
      .mockResolvedValueOnce(proposed(edit))
      .mockResolvedValueOnce(proposed(next, "second"))
      .mockResolvedValueOnce(reply("完成"))
    vi.stubGlobal("fetch", fetch)
    await runCartography({ ...options, history: [{ role: "user", content: "前文" }] })
    expect(apply).toHaveBeenCalledTimes(2)
    expect(approve).toHaveBeenCalledTimes(2)
    const final = JSON.parse(fetch.mock.calls[2][1].body)
    expect(final.messages.map((m: { role: string }) => m.role)).toEqual(
      ["system", "user", "user", "assistant", "tool", "assistant", "tool"])
    expect(final.messages.at(-1).tool_call_id).toBe("second")
  })
})
