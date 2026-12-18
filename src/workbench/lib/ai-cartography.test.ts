import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cartographyTools, type Cartography } from "./ai-cartography"
import { endpoint, profiles, runCartography, type AIConfig } from "./ai-client"

const config: AIConfig = { protocol: "compatible", endpoint: "/v1", model: "test", apiKey: "" }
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
    context: "{}",
    onMessage: vi.fn(),
    messages: [{ role: "user" as const, content: "hi" }],
  }
  return { options, approve, apply, controller, change: () => revision++ }
}
describe("AI cartography", () => {
  beforeEach(() => {
    vi.stubGlobal("location", { origin: "https://editor.test" })
  })
  afterEach(() => vi.unstubAllGlobals())
  it("rejects insecure or ambiguous endpoints", () => {
    for (const address of ["http://example.com", "example.com/v1", "//example.com", "/v1?key=123"])
      expect(() => endpoint({ ...config, endpoint: address }, "chat")).toThrow()
    expect(endpoint(config, "chat")).toBe("https://editor.test/v1/chat/completions")
  })
  it("reads Muse profiles and uses the selected gateway profile", async () => {
    const gateway: AIConfig = { ...config, protocol: "muse", endpoint: "/v1/ai" }
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: [{ id: "test", name: "Test", model: "Model" }] }))
      .mockResolvedValueOnce(Response.json({ data: { message: { content: "ok" } } }))
    vi.stubGlobal("fetch", fetch)
    const { options } = setup()
    expect(await profiles(gateway, options.signal)).toHaveLength(1)
    await runCartography({ ...options, config: gateway })
    expect(fetch.mock.calls[0][0]).toBe("https://editor.test/v1/ai/profiles")
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ mode: "cartography", profile_id: "test" })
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
