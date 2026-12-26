import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cartographyTools, type Cartography } from "./ai-cartography"
import { endpoint, runCartography, type AIConfig } from "./ai-client"

const config: AIConfig = { protocol: "openai", endpoint: "/v1", model: "test", apiKey: "" }
const edit = {
  expectedRevision: 1,
  intentSummary: "背景",
  transaction: {
    operations: [{ op: "setLayerProperties", layerId: "land", paint: { "background-color": "#112233" } }],
  },
}
function setup() {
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
  const tools = cartographyTools(() => host, undefined, controller, approve)
  const options = {
    ...tools,
    config,
    signal: controller.signal,

    onMessage: vi.fn(),
    messages: [{ role: "user" as const, content: "hi" }],
  }
  return { options, approve, apply, controller, host, change: () => revision++ }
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
          content: ["a", "b"].map((id) => ({ type: "tool_use", id, name: "map_get_context", input: {} })),
        }),
      )
      .mockResolvedValueOnce(Response.json({ content: [{ type: "text", text: "ok" }] }))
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
    const reply = (message: unknown) => Response.json({ choices: [{ message }] })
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
    expect(body.tools).toHaveLength(8)
    expect(body.messages.at(-1)).toMatchObject({ role: "tool", tool_call_id: "a" })
    expect(body.messages.at(-1).content).not.toContain("private.example")
    expect(options.onMessage).toHaveBeenCalledWith("ok")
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
