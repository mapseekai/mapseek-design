// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { StyleStore } from "../lib/store/stylestore"
import { App } from "./App"

vi.mock("./MapMaplibreGl", () => ({ default: () => null }))
vi.mock("@maplibre/maplibre-gl-style-spec", async (original) => {
  const spec = await original<typeof import("@maplibre/maplibre-gl-style-spec")>()
  return { ...spec, validateStyleMin: vi.fn(spec.validateStyleMin) }
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
})

it("reuses valid JSON only until style normalization changes the document", async () => {
  const app = new App({ confirm: async () => true })
  const save = vi.spyOn(app, "saveStyle").mockImplementation(() => {})
  vi.spyOn(app, "setState").mockImplementation(() => {})
  useEditorUiStore.getState().setActiveSideView("codeEditor")
  render(app.render().props.codeEditor)
  const editor = await waitForJsonEditor()
  async function edit(value: object) {
    vi.mocked(validateStyleMin).mockClear()
    await act(async () => editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: JSON.stringify(value) },
    }))
  }
  const document = { version: 8, sources: {}, layers: [] }
  await edit({ ...document, id: "existing" })
  expect(validateStyleMin).toHaveBeenCalledOnce()
  expect(save).toHaveBeenCalledOnce()

  expect(save.mock.calls[0][0].id).toBe(app.state.mapStyle.id)
  // Missing and foreign IDs both resolve to the already validated active document.
  await edit(document)
  expect(validateStyleMin).toHaveBeenCalledOnce()
  expect(save.mock.calls[1][0].id).toBe(app.state.mapStyle.id)
  expect(save).toHaveBeenCalledTimes(2)

  await edit({ ...document, version: 7 })
  expect(save).toHaveBeenCalledTimes(2)
})

it("keeps the active draft identity across pasted documents, focused edits and undo", async () => {
  const app = new App({ confirm: async () => true })
  app.setState = ((patch: object) => { app.state = { ...app.state, ...patch } }) as typeof app.setState
  const store = new StyleStore()
  const original = { version: 8 as const, id: "A", name: "original", sources: {}, layers: [] }
  store.save(original)
  const notes = JSON.stringify([{ id: "n", text: "A", resolved: false, scope: "location", target: { anchor: [1, 2] } }])
  localStorage.setItem("mapseek-design:notes:A", notes)
  app.styleStore = store
  app.onStyleChanged({ ...original, id: "B" }, { initialLoad: true, save: false })
  useEditorUiStore.getState().setActiveSideView("codeEditor")
  render(app.render().props.codeEditor)
  const editor = await waitForJsonEditor()
  editor.focus()
  for (const id of ["A", undefined, undefined]) {
    const name = "edit-" + app.draftRevision
    await act(async () => editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: JSON.stringify({ ...original, id, name }) },
    }))
    await waitFor(async () => expect(await store.getLatestStyle()).toMatchObject({ id: "B", name }), { timeout: 3000 })
  }
  app.onUndo()
  await app.flushPendingDraft()
  expect((await new StyleStore().getLatestStyle()).id).toBe("B")
  expect(localStorage.getItem("mapseek-design:notes:A")).toBe(notes)
  expect(JSON.parse(localStorage.getItem("mapseek-design:style:A") ?? "null")).toEqual(original)
  expect(store.mapStyles.sort()).toEqual(["A", "B"])
})
