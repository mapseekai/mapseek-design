// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { validateLayerEdit } from "../lib/validate-layer-edit"
import { setFillStroke } from "../lib/style-library"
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

function aiEdit(app: App) {
  app.state = { ...app.state, loaded: true, mapTool: "ai" }
  return {
    expectedRevision: app.draftRevision,
    intentSummary: "Adjust opacity",
    transaction: {
      operations: [{ op: "setLayerProperties", layerId: "b", paint: background(0.4).paint }],
    },
  }
}

it("reuses the validated AI result and validates undo independently", async () => {
  const app = editor()
  const args = aiEdit(app)
  await app.applyCartography(args)
  expect(validateStyleMin).toHaveBeenCalledOnce()
  expect(vi.mocked(validateStyleMin).mock.calls[0][0]).toBe(app.state.mapStyle)
  expect(app.state.mapStyle.layers[1]).toEqual(background(0.4))
  app.onUndo()
  expect(validateStyleMin).toHaveBeenCalledTimes(2)
  expect(app.state.mapStyle.layers[1].paint).toBeUndefined()
})

it("validates again when URL resolution changes the AI result", async () => {
  const app = editor()
  app.revisionStore.addRevision({
    ...app.state.mapStyle,
    metadata: { "maputnik:openmaptiles_access_token": "example" },
    sources: { roads: { type: "vector", url: "https://api.maptiler.com/roads?key={key}" } },
  })
  await app.applyCartography(aiEdit(app))
  expect(validateStyleMin).toHaveBeenCalledTimes(2)
  expect(vi.mocked(validateStyleMin).mock.calls[1][0]).toBe(app.state.mapStyle)
  expect(app.state.mapStyle.sources.roads).toMatchObject({ url: "https://api.maptiler.com/roads?key=example" })
})

it("rejects aborted and stale AI edits before validation or saving", async () => {
  const app = editor()
  const args = aiEdit(app)
  const controller = new AbortController()
  const pending = app.applyCartography({ ...args, signal: controller.signal })
  controller.abort()
  await expect(pending).rejects.toMatchObject({ name: "AbortError" })
  const stale = app.applyCartography(args)
  app.draftRevision++
  await expect(stale).rejects.toThrow("AI_REVISION_CONFLICT")
  expect(validateStyleMin).not.toHaveBeenCalled()
  expect(app.saveStyle).not.toHaveBeenCalled()
})

it("validates an edited polygon and its outline together and falls back on structural changes", () => {
  const app = editor()
  const area = { id: "park", type: "fill" as const, source: "tiles", "source-layer": "land" }
  const polygon = setFillStroke(area, { strokeWidth: 2, strokeColor: "red" })
  app.onStyleChanged({
    ...app.state.mapStyle,
    sources: { tiles: { type: "vector", url: "https://example.org/tiles.json" } },
    layers: [...app.state.mapStyle.layers, polygon],
  }, { save: false })
  vi.clearAllMocks()
  app.onLayerVisibilityToggle(2)
  expect(app.state.mapStyle.layers[3].layout?.visibility).toBe("none")
  expect(validateStyleMin).not.toHaveBeenCalled()
  expect(vi.mocked(validateStyleMin.layer).mock.calls.map(([options]) => options.key)).toEqual(["layers[2]", "layers[3]"])
  app.onLayerChanged(2, area)
  expect(validateStyleMin).toHaveBeenCalledOnce()
  expect(app.state.mapStyle.layers).toHaveLength(3)
  app.onLayerChanged(2, polygon)
  expect(validateStyleMin).toHaveBeenCalledTimes(2)
  vi.clearAllMocks()
  app.onLayerChanged(2, { ...polygon, minzoom: 30 })
  expect(validateStyleMin).not.toHaveBeenCalled()
  const errors = useEditorUiStore.getState().errors
  expect(errors.map(e => e.parsed?.data.index)).toEqual([2, 3])
  expect(errors.map(e => e.message)).toEqual(validateStyleMin(app.state.mapStyle).map(e => e.message))
})

it("keeps selection, generated outlines and the last valid preview across large changes", () => {
  const app = editor()
  const layers = Array.from({ length: 128 }, (_, i) => setFillStroke(
    { id: "area-" + i, type: "fill", source: "tiles", "source-layer": "land" },
    { strokeWidth: 2, strokeColor: "red" },
  ))
  app.onStyleChanged({
    ...app.state.mapStyle,
    sources: { tiles: { type: "vector", url: "https://example.org/tiles.json" } },
    layers,
  }, { save: false })
  const original = app.state.mapStyle
  expect(original.layers).toHaveLength(256)
  useEditorUiStore.getState().setSelectedLayer(0, "area-0")
  app.onStyleChanged({
    ...original, layers: [...original.layers.slice(2), ...original.layers.slice(0, 2)],
  }, { save: false })
  const valid = app.state.mapStyle
  expect(useEditorUiStore.getState()).toMatchObject({ selectedLayerIndex: 254, selectedLayerOriginalId: "area-0" })
  expect(valid.layers.slice(-2)).toEqual(original.layers.slice(0, 2))
  const invalid = valid.layers.slice()
  invalid[254] = { ...layers[0], source: "missing" } as typeof invalid[number]
  app.onStyleChanged({ ...valid, layers: invalid }, { save: false })
  expect(useEditorUiStore.getState().errors[0].parsed?.data).toMatchObject({ index: 254, key: "source" })
  expect(app.state.dirtyMapStyle).toBe(valid)
  app.onStyleChanged(valid, { save: false })
  expect(app.state.dirtyMapStyle).toBeUndefined()
  expect(useEditorUiStore.getState().errors).toEqual([])
  app.onStyleChanged({ ...valid, layers: [...valid.layers, valid.layers[0]] }, { save: false })
  expect(app.state.mapStyle).toBe(valid)
})
