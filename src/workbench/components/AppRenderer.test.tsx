// @vitest-environment jsdom
import type { Map } from "maplibre-gl"
import { expect, it, vi } from "vitest"
import { App } from "./App"
import type { StyleStorage } from "../lib/store/style-store-factory"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

vi.mock("./MapMaplibreGl", () => ({ default: () => null }))

it("saves the active renderer camera through both switches and ignores an old disposal", async () => {
  useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  const app = new App({ confirm: async () => true })
  app.setState = ((patch: object, done?: () => void) => {
    app.state = { ...app.state, ...patch }
    done?.()
  }) as typeof app.setState
  vi.spyOn(app, "forceUpdate").mockImplementation(() => {})
  vi.spyOn(app, "saveStyle").mockImplementation(() => {})
  vi.spyOn(app, "scheduleFetchSources").mockImplementation(() => {})
  vi.spyOn(app, "setStateInUrl").mockImplementation(() => {})
  const save = vi.fn((document) => document)
  app.styleStore = { save } as unknown as StyleStorage
  app.state = { ...app.state, loaded: true }
  app.onStyleChanged({
    id: "renderer-test",
    version: 8,
    sources: {},
    layers: [],
    center: [0, 0],
    zoom: 1,
    pitch: 20,
  })

  const mapLibre = {
    getStyle: () => app.state.mapStyle,
    getCenter: () => ({ lng: 12, lat: 17 }),
    getZoom: () => 14,
    getBearing: () => 0,
    getPitch: () => 30,
  } as unknown as Map
  const mapLibreProps = () => app.mapRenderer().props.children.props
  const analyze = vi.spyOn(app.layerWatcher, "analyzeMap")
  const dispose = vi.spyOn(app.layerWatcher, "dispose")
  const first = mapLibreProps()
  first.onMapLoaded(mapLibre)
  expect(app.getCurrentCamera()?.zoom).toBe(14)

  app.onChangeMetadataProperty("maputnik:renderer", "ol")
  expect(app.getCurrentCamera()).toBeUndefined()
  const openLayersProps = app.mapRenderer().props.children.props.children.props
  let zoom = 3
  const openLayers = {
    getCamera: () => ({ center: [150, 20] as [number, number], zoom, bearing: 16 }),
  }
  openLayersProps.onMapLoaded(openLayers)
  first.onMapRemoved?.(mapLibre)
  expect(app.getCurrentCamera()?.zoom).toBe(3)
  app.handleMapDataChange({ map: mapLibre })
  expect(analyze).not.toHaveBeenCalled()
  zoom = 5
  await app.handleSaveStyle()
  expect(save.mock.lastCall?.[0]).toMatchObject({
    center: [150, 20],
    zoom: 5,
    bearing: 16,
    pitch: 20,
  })

  app.handleExport()
  const exportDialog = app.render().props.modals.find(
    (modal: { key?: string } | null) => modal?.key === "modal-export",
  )
  expect(exportDialog.props.children.props.getMap()).toBeNull()

  app.onChangeMetadataProperty("maputnik:renderer", "mlgljs")
  expect(app.getCurrentCamera()).toBeUndefined()
  const secondMap = { ...mapLibre, getZoom: () => 11 } as unknown as Map
  mapLibreProps().onMapLoaded(secondMap)
  openLayersProps.onMapRemoved?.(openLayers)
  await app.handleSaveStyle()
  expect(save.mock.lastCall?.[0]).toMatchObject({ zoom: 11, pitch: 30 })
  app.handleMapDataChange({ map: secondMap })
  expect(analyze).toHaveBeenCalledExactlyOnceWith(secondMap)
  mapLibreProps().onMapRemoved(secondMap)
  expect(dispose).toHaveBeenCalledOnce()
})
