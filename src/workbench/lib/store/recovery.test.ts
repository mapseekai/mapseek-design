// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { ApiStyleStore } from "./apistore"
import { StyleStore } from "./stylestore"
import { createStyleStore } from "./style-store-factory"
import { useEditorUiStore } from "./editor-ui-store"

const sockets = vi.hoisted(() => [] as { onmessage: ((event: { data: string }) => void) | null, close: () => void }[])
vi.mock("reconnecting-websocket", () => ({
  default: class {
    onmessage = null
    close = vi.fn()
    constructor() { sockets.push(this) }
  },
}))

const sample = { id: "sample", version: 8 as const, sources: {}, layers: [] }
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  localStorage.clear()
  sockets.length = 0
})

it.each(["{", JSON.stringify({ ...sample, layers: [{ type: "background" }] })])(
  "keeps broken input available and allows a new draft after recovery (%s)", async (raw) => {
    localStorage.setItem("mapseek-design:latest_style", "sample")
    localStorage.setItem("mapseek-design:style:sample", raw)
    const change = vi.fn()
    const store = await createStyleStore(change, async () => true, sample)
    const [fallback] = change.mock.calls[0]
    expect(fallback.layers).toEqual([])
    expect(useEditorUiStore.getState().recoveryText).toBe(raw)
    expect(useEditorUiStore.getState().infos.length).toBeGreaterThan(0)
    await store.save({ ...fallback, name: "recovered" })
    expect(localStorage.getItem("mapseek-design:style:sample")).toBe(raw)
    expect(await store.getLatestStyle()).toMatchObject({ name: "recovered" })
  },
)

it.each(["source", "source-layer"])("keeps malformed %s names out of searchable drafts", (key) => {
  const local = new StyleStore(sample)
  local.save(sample)
  const malformed = {
    ...sample,
    id: "malformed",
    layers: [{ id: "roads", type: "line" as const, source: "streets", [key]: 12 }],
  }
  expect(() => local.save(malformed)).toThrow(/layers\[0\]/)
  expect(localStorage.getItem("mapseek-design:latest_style")).toBe("sample")
})

it("recovers a legacy draft even without a previous pointer, leaving corrupt entries untouched", async () => {
  const local = new StyleStore(sample)
  localStorage.setItem("mapseek-design:style:broken", "{")
  localStorage.setItem("mapseek-design:style:unusable", "null")
  localStorage.setItem("mapseek-design:style:older", JSON.stringify({ ...sample, id: "older" }))
  localStorage.setItem("mapseek-design:latest_style", "broken")
  const recovered = await local.getLatestStyle()
  expect(recovered.id).toBe("older")
  local.save({ ...recovered, name: "restored" })
  expect(localStorage.getItem("mapseek-design:previous_style")).not.toBe("broken")
  expect(localStorage.getItem("mapseek-design:style:broken")).toBe("{")
  expect((await local.getLatestStyle()).name).toBe("restored")
})

it("can recover an earlier document when the latest draft is broken", async () => {
  const local = new StyleStore(sample)
  local.save({ ...sample, id: "older" })
  local.save({ ...sample, id: "recent" })
  localStorage.setItem("mapseek-design:style:recent", "{")
  const change = vi.fn()
  await createStyleStore(change, async () => true, sample)
  expect(change.mock.calls[0][0].id).toBe("older")
})

it("can still open the initial map if storage is inaccessible", async () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => { throw new Error("denied") })
  const change = vi.fn()
  await createStyleStore(change, async () => true, sample)
  expect(change.mock.calls[0][0].layers).toEqual([])
  expect(useEditorUiStore.getState().infos.length).toBeGreaterThan(0)
})

it("discards malformed frames, accepts a valid frame and closes the socket", () => {
  const onLocalStyleChange = vi.fn()
  const onError = vi.fn()
  const api = new ApiStyleStore({ onLocalStyleChange, onError })
  api.notifyLocalChanges()
  const socket = sockets[0]
  socket.onmessage?.({ data: "{" })
  socket.onmessage?.({ data: JSON.stringify({ ...sample, layers: [{}] }) })
  expect(onLocalStyleChange).not.toHaveBeenCalled()
  expect(onError).toHaveBeenCalledTimes(2)
  socket.onmessage?.({ data: JSON.stringify(sample) })
  expect(onLocalStyleChange).toHaveBeenCalledWith(sample)
  api.dispose()
  expect(socket.close).toHaveBeenCalledOnce()
  expect(socket.onmessage).toBeNull()
})

it("waits for desktop write acknowledgement and preserves order through failures", async () => {
  let finish!: (result: Response) => void
  const fetch = vi.fn()
    .mockReturnValueOnce(new Promise<Response>((resolve) => { finish = resolve }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockRejectedValueOnce(new Error("offline"))
  vi.stubGlobal("fetch", fetch)
  const api = new ApiStyleStore({})
  const first = api.save(sample)
  const next = api.save({ ...sample, name: "second" })
  await Promise.resolve()
  expect(fetch).toHaveBeenCalledTimes(1)
  finish(new Response(null, { status: 500 }))
  await expect(first).rejects.toThrow(/500/)
  await expect(next).resolves.toMatchObject({ name: "second" })
  await expect(api.save(sample)).rejects.toThrow("offline")
})
