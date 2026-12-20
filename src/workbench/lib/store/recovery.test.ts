// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { StyleStore } from "./stylestore"
import { createStyleStore } from "./style-store-factory"
import { useEditorUiStore } from "./editor-ui-store"

const sample = { id: "sample", version: 8 as const, sources: {}, layers: [] }
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  localStorage.clear()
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

it("opens the initial style and saves edits locally without contacting a service", async () => {
  const fetch = vi.fn()
  vi.stubGlobal("fetch", fetch)
  const change = vi.fn()
  const store = await createStyleStore(change, async () => true, sample)
  expect(change).toHaveBeenCalledExactlyOnceWith(sample, { initialLoad: true, save: false })
  expect(localStorage.getItem("mapseek-design:latest_style")).toBeNull()
  await store.save({ ...sample, name: "Edited" })
  expect(await new StyleStore().getLatestStyle()).toMatchObject({ id: sample.id, name: "Edited" })
  expect(fetch).not.toHaveBeenCalled()
})
