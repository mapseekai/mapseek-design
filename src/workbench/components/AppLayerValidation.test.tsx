// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { validateLayerEdit } from "../lib/validate-layer-edit"
import { App } from "./App"

vi.mock("./MapMaplibreGl", () => ({ default: () => null }))
vi.mock("@maplibre/maplibre-gl-style-spec", async (original) => {
  const spec = await original<typeof import("@maplibre/maplibre-gl-style-spec")>()
  return {
    ...spec,
    validateStyleMin: Object.assign(vi.fn(spec.validateStyleMin), {
      layer: vi.fn(spec.validateStyleMin.layer),
    }),
  }
})

beforeEach(() => {
  useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  vi.clearAllMocks()
})

function editor() {
  const app = new App({ confirm: async () => true })
  app.setState = ((patch: object) => {
    app.state = { ...app.state, ...patch }
  }) as typeof app.setState
  vi.spyOn(app, "saveStyle").mockImplementation(() => {})
  app.onStyleChanged({
    version: 8,
    id: "map",
    sources: {},
    layers: ["a", "b"].map(id => ({ id, type: "background" as const })),
  }, { save: false })
  expect(validateStyleMin).toHaveBeenCalledOnce()
  vi.clearAllMocks()
  return app
}

function background(opacity: number) {
  return { id: "b", type: "background" as const, paint: { "background-opacity": opacity } }
}

it("validates only the edited layer, reports full-document errors and retains the last valid preview", () => {
  const app = editor()
  app.onLayerVisibilityToggle(0)
  app.onLayerChanged(1, background(0.4))
  const lastValid = app.state.mapStyle
  app.onLayerChanged(1, background(2))
  expect(validateStyleMin).not.toHaveBeenCalled()
  expect(validateStyleMin.layer).toHaveBeenCalledTimes(3)
  expect(app.state.dirtyMapStyle).toBe(lastValid)
  expect(app.saveStyle).toHaveBeenLastCalledWith(app.state.mapStyle, "invalid")
  const errors = useEditorUiStore.getState().errors
  expect(errors[0].parsed?.data).toMatchObject({ index: 1, key: "paint.background-opacity" })
  expect(errors.map(e => e.message)).toEqual(validateStyleMin(app.state.mapStyle).map(e => e.message))

  vi.clearAllMocks()
  app.onLayerVisibilityToggle(0)
  expect(validateStyleMin).toHaveBeenCalledOnce()
  expect(useEditorUiStore.getState().errors).toEqual(errors)
  app.onLayerChanged(1, background(0.8))
  expect(validateStyleMin).toHaveBeenCalledTimes(2)
  expect(app.state.dirtyMapStyle).toBeUndefined()
  expect(useEditorUiStore.getState().errors).toEqual([])
  expect(app.saveStyle).toHaveBeenLastCalledWith(app.state.mapStyle, "valid")
})

it("validates the whole document on history changes, renames and normalization", () => {
  const app = editor()
  app.onLayerChanged(1, background(0.5))
  app.onUndo()
  app.onRedo()
  app.onLayerIdChange(1, "b", "new")
  expect(validateStyleMin).toHaveBeenCalledTimes(3)
  app.onLayerChanged(1, { ...background(0.6), id: "new", interactive: true } as ReturnType<typeof background>)
  expect(validateStyleMin).toHaveBeenCalledTimes(4)
  expect(validateStyleMin.layer).toHaveBeenCalledOnce()
})

it("falls back when references, root changes or another layer could invalidate the document", () => {
  const previous = editor().state.mapStyle
  const [first] = previous.layers
  const layers = [first, background(0.2)]
  validateLayerEdit(previous, { ...previous, layers, glyphs: "invalid" }, 1)
  validateLayerEdit(previous, { ...previous, layers: [{ ...first }, background(0.2)] }, 1)
  validateLayerEdit(previous, { ...previous, layers: [first, { ...background(0.2), ref: "a" } as ReturnType<typeof background>] }, 1)
  expect(validateStyleMin).toHaveBeenCalledTimes(3)
  expect(validateStyleMin.layer).not.toHaveBeenCalled()
})

it("reports the missing vector source at the same layer key as full validation", () => {
  const app = editor()
  const layer = { id: "roads", type: "line" as const, source: "tiles", "source-layer": "roads" }
  app.onStyleChanged({
    ...app.state.mapStyle,
    sources: { tiles: { type: "vector", url: "https://example.org/tiles.json" } },
    layers: [app.state.mapStyle.layers[0], layer],
  }, { save: false })
  vi.clearAllMocks()
  app.onLayerChanged(1, { ...layer, source: "missing" })
  expect(validateStyleMin.layer).toHaveBeenCalledOnce()
  expect(validateStyleMin).not.toHaveBeenCalled()
  const errors = useEditorUiStore.getState().errors
  expect(errors[0].parsed?.data).toMatchObject({ index: 1, key: "source" })
  expect(errors.map(e => e.message)).toEqual(validateStyleMin(app.state.mapStyle).map(e => e.message))
})
