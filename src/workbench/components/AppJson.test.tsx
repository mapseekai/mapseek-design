// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { App } from "./App"

vi.mock("./MapMaplibreGl", () => ({ default: () => null }))
vi.mock("@maplibre/maplibre-gl-style-spec", async (original) => {
  const spec = await original<typeof import("@maplibre/maplibre-gl-style-spec")>()
  return { ...spec, validateStyleMin: vi.fn(spec.validateStyleMin) }
})

afterEach(() => {
  cleanup()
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

  // A missing ID is valid JSON, but the app must check the generated document.
  await edit(document)
  expect(validateStyleMin).toHaveBeenCalledTimes(2)
  expect(validateStyleMin).toHaveBeenLastCalledWith(expect.objectContaining({ id: expect.any(String) }))
  expect(save).toHaveBeenCalledTimes(2)

  await edit({ ...document, version: 7 })
  expect(save).toHaveBeenCalledTimes(2)
})
