// @vitest-environment jsdom
import type { Map } from "maplibre-gl"
import { expect, it, vi } from "vitest"
import MapMaplibreGl from "./MapMaplibreGl"
import { App } from "./App"
import type { StyleStorage } from "../lib/store/style-store-factory"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

vi.mock("./MapMaplibreGl", () => ({ default: () => null }))

it("uses MapLibre for legacy renderer metadata and ignores stale map events", async () => {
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
    metadata: { "maputnik:renderer": "ol", custom: "keep" },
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
  const mapLibreProps = () => app.mapRenderer().props.children[0].props
  const analyze = vi.spyOn(app.layerWatcher, "analyzeMap")
  const dispose = vi.spyOn(app.layerWatcher, "dispose")
  const first = mapLibreProps()
  first.onMapLoaded(mapLibre)
  expect(app.getCurrentCamera()?.zoom).toBe(14)

  expect(app.mapRenderer().props.children[0].type).toBe(MapMaplibreGl)
  await app.handleSaveStyle()
  expect(save.mock.lastCall?.[0]).toMatchObject({
    center: [12, 17], zoom: 14, bearing: 0, pitch: 30,
    metadata: { "maputnik:renderer": "ol", custom: "keep" },
  })

  app.handleExport()
  const rendered = app.render()
  const exportDialog = rendered.props.modals.find(
    (modal: { key?: string } | null) => modal?.key === "modal-export",
  )
  expect(exportDialog).toBeTruthy()
  expect(rendered.props.toolbar.props.exportPngDisabled).toBe(false)

  const secondMap = { ...mapLibre, getZoom: () => 11 } as unknown as Map
  mapLibreProps().onMapLoaded(secondMap)
  first.onMapRemoved(mapLibre)
  app.handleMapDataChange({ map: mapLibre })
  expect(analyze).not.toHaveBeenCalled()
  await app.handleSaveStyle()
  expect(save.mock.lastCall?.[0]).toMatchObject({ zoom: 11, pitch: 30 })
  app.handleMapDataChange({ map: secondMap })
  expect(analyze).toHaveBeenCalledExactlyOnceWith(secondMap)
  mapLibreProps().onMapRemoved(secondMap)
  expect(dispose).toHaveBeenCalledOnce()
})
