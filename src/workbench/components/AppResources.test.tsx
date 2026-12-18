// @vitest-environment jsdom

import type { SourceSpecification, StyleSpecification } from "maplibre-gl"
import { waitFor } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { extractLayerFieldMetadata } from "../hooks/use-layer-field-metadata"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import type { StyleSpecificationWithId } from "../lib/definitions"
import { App } from "./App"

vi.mock("./MapMaplibreGl", () => ({ default: () => null }))

const emptyStyle: StyleSpecificationWithId = { version: 8, id: "test", sources: {}, layers: [] }

function createApp(mapStyle = emptyStyle) {
  const app = new App({ confirm: async () => true })
  app.state = { ...app.state, mapStyle }
  vi.spyOn(app, "setState").mockImplementation((patch) => {
    app.state = { ...app.state, ...patch }
  })
  return app
}

function deferredResponse() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((settle) => {
    resolve = settle
  })
  return { promise, resolve }
}

function tileJSON(layer: string, field: string) {
  return new Response(JSON.stringify({ vector_layers: [{ id: layer, fields: { [field]: "Number" } }] }))
}

function vectorSource(resource: string): SourceSpecification {
  return { type: "vector", url: `https://example.test/${resource}.json` }
}

function inlineSource(field: string): SourceSpecification {
  return {
    type: "geojson",
    data: {
      type: "Feature",
      properties: { [field]: 1 },
      geometry: { type: "Point", coordinates: [0, 0] },
    },
  }
}

beforeEach(() => {
  useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it("uses the current inline source definition for replacement, type change and undo", async () => {
  const layer = { id: "places", type: "circle" as const, source: "places" }
  const initial = { ...emptyStyle, layers: [layer], sources: { places: inlineSource("old") } }
  const app = createApp(initial)
  const readFields = () =>
    extractLayerFieldMetadata(layer, useEditorUiStore.getState().sources.places).map(({ name }) => name)
  await app.fetchSources()
  expect(readFields()).toEqual(["old"])

  app.state = { ...app.state, mapStyle: { ...initial, sources: { places: inlineSource("new") } } }
  await app.fetchSources()
  expect(readFields()).toEqual(["new"])

  app.state = { ...app.state, mapStyle: { ...initial, sources: { places: {
    type: "geojson", data: "https://example.test/new.geojson",
  } } } }
  await app.fetchSources()
  expect(readFields()).toEqual([])
  expect(useEditorUiStore.getState().sources.places).toMatchObject({
    type: "geojson", data: "https://example.test/new.geojson",
  })

  app.state = { ...app.state, mapStyle: { ...initial, sources: { places: {
    type: "vector", tiles: ["https://example.test/{z}/{x}/{y}.pbf"],
  } } } }
  await app.fetchSources()
  expect(useEditorUiStore.getState().sources.places.type).toBe("vector")

  app.state = { ...app.state, mapStyle: initial }
  await app.fetchSources()
  expect(readFields()).toEqual(["old"])
})

it("keeps one TileJSON request across rename and overlapping refreshes", async () => {
  const app = createApp({ ...emptyStyle, sources: { roads: vectorSource("roads") } })
  vi.spyOn(app, "scheduleFetchSources").mockImplementation(() => {})
  const response = deferredResponse()
  const fetch = vi.fn(() => response.promise)
  vi.stubGlobal("fetch", fetch)

  const loading = app.fetchSources()
  app.state = { ...app.state, mapStyle: { ...app.state.mapStyle, name: "renamed" } }
  const overlapping = app.fetchSources()
  response.resolve(tileJSON("road", "rank"))
  await Promise.all([loading, overlapping])

  expect(useEditorUiStore.getState().sources.roads.fields).toEqual({ road: ["rank"] })
  await app.fetchSources()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it("retries failed metadata without reloading the source that succeeded", async () => {
  const app = createApp({
    ...emptyStyle,
    sources: { roads: vectorSource("roads"), places: vectorSource("places") },
  })
  vi.spyOn(console, "error").mockImplementation(() => {})
  const roads = vi.fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(tileJSON("road", "rank"))
  const places = vi.fn(() => Promise.resolve(tileJSON("poi", "name")))
  vi.stubGlobal("fetch", (url: string) => url.endsWith("roads.json") ? roads() : places())

  await app.fetchSources()
  const loadedPlaces = useEditorUiStore.getState().sources.places
  expect(loadedPlaces.fields).toEqual({ poi: ["name"] })
  expect(useEditorUiStore.getState().sources.roads.layers).toEqual([])
  await app.fetchSources()
  expect(useEditorUiStore.getState().sources.roads.fields).toEqual({ road: ["rank"] })
  expect(useEditorUiStore.getState().sources.places).toBe(loadedPlaces)
  expect(roads).toHaveBeenCalledTimes(2)
  expect(places).toHaveBeenCalledTimes(1)
})

it("ignores an old response after a source URL changes", async () => {
  const app = createApp({ ...emptyStyle, sources: { roads: vectorSource("old") } })
  vi.spyOn(app, "scheduleFetchSources").mockImplementation(() => {})
  const old = deferredResponse()
  const fetch = vi.fn((url: string) =>
    url.endsWith("old.json") ? old.promise : Promise.resolve(tileJSON("road", "new")),
  )
  vi.stubGlobal("fetch", fetch)
  const first = app.fetchSources()
  app.state = {
    ...app.state,
    mapStyle: { ...emptyStyle, sources: { roads: vectorSource("replacement") } },
  }
  const second = app.fetchSources()
  await waitFor(() => expect(useEditorUiStore.getState().sources.roads?.fields).toEqual({ road: ["new"] }))
  old.resolve(tileJSON("road", "old"))
  await Promise.all([first, second])
  expect(useEditorUiStore.getState().sources.roads.fields).toEqual({ road: ["new"] })
})

it("does not serialize the inline source collection on tile events", async () => {
  vi.useFakeTimers()
  const sources = { places: inlineSource("name") }
  const app = createApp({ ...emptyStyle, sources })
  await app.fetchSources()
  vi.spyOn(app.layerWatcher, "analyzeMap").mockImplementation(() => {})
  const stringify = vi.spyOn(JSON, "stringify")
  const map = {} as NonNullable<Parameters<App["handleMapDataChange"]>[0]["map"]>
  app.mapInstance = map
  for (let i = 0; i < 100; i++) app.handleMapDataChange({ map })
  expect(app.layerWatcher.analyzeMap).toHaveBeenCalledTimes(100)
  const serializedSources = stringify.mock.calls.filter(([value]) => value?.sources === sources)
  expect(serializedSources).toHaveLength(0)
})

it("keeps matching sprite atlases through rename and only loads the modified atlas", async () => {
  const current: StyleSpecification["sprite"] = [
    { id: "default", url: "https://example.test/primary" },
    { id: "extra", url: "https://example.test/secondary" },
  ]
  const app = createApp({ ...emptyStyle, sprite: current })
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith(".json")) {
      return new Response(JSON.stringify({ pin: { x: 0, y: 0, width: 16, height: 16 } }))
    }
    return { ok: true, blob: async () => new Blob(["sprite"], { type: "image/png" }) } as Response
  })
  vi.stubGlobal("fetch", fetch)

  await app.updateIcons(current)
  const getPreviews = () => useEditorUiStore.getState().spritePreviews
  expect(useEditorUiStore.getState().spriteSources).toEqual([
    { id: "default", icons: ["pin"] },
    { id: "extra", icons: ["extra:pin"] },
  ])
  const primary = getPreviews().pin
  expect(Object.keys(getPreviews())).toEqual(["pin", "extra:pin"])
  expect(fetch).toHaveBeenCalledTimes(4)
  app.onStyleChanged(
    { ...app.state.mapStyle, name: "renamed", sprite: current.map((entry) => ({ ...entry })) },
    { save: false, addRevision: false },
  )
  expect(getPreviews().pin).toBe(primary)
  expect(Object.keys(getPreviews())).toEqual(["pin", "extra:pin"])
  expect(fetch).toHaveBeenCalledTimes(4)

  const updated = [current[0], { id: "extra", url: "https://example.test/revised" }]
  const replacing = app.updateIcons(updated)
  expect(getPreviews().pin).toBe(primary)
  expect(getPreviews()["extra:pin"]).toBeUndefined()
  await replacing
  expect(getPreviews().pin).toBe(primary)
  expect(fetch.mock.calls.slice(4).map(([url]) => url)).toEqual([
    "https://example.test/revised.json",
    "https://example.test/revised.png",
  ])
})

it("automatically retries once and ignores repeat tile events during an outage", async () => {
  vi.useFakeTimers()
  vi.spyOn(console, "error").mockImplementation(() => {})
  const app = createApp({ ...emptyStyle, sources: { roads: vectorSource("roads") } })
  const fetch = vi.fn().mockRejectedValue(new Error("offline"))
  vi.stubGlobal("fetch", fetch)
  vi.spyOn(app.layerWatcher, "analyzeMap").mockImplementation(() => {})
  await app.fetchSources(false)
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(useEditorUiStore.getState().sources.roads.metadataLoadFailed).toBe(true)

  const map = {} as NonNullable<Parameters<App["handleMapDataChange"]>[0]["map"]>
  app.mapInstance = map
  for (let i = 0; i < 100; i++) app.handleMapDataChange({ map })
  await vi.advanceTimersByTimeAsync(4999)
  expect(fetch).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1)
  expect(fetch).toHaveBeenCalledTimes(2)
  for (let i = 0; i < 100; i++) app.handleMapDataChange({ map })
  expect(app.layerWatcher.analyzeMap).toHaveBeenCalledTimes(200)
  await vi.advanceTimersByTimeAsync(20000)
  expect(fetch).toHaveBeenCalledTimes(2)

  fetch.mockResolvedValueOnce(tileJSON("road", "rank"))
  await app.fetchSources()
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(useEditorUiStore.getState().sources.roads).toMatchObject({
    fields: { road: ["rank"] }, metadataLoadFailed: false,
  })
})

it("retains TileJSON requests for equivalent definitions and reloads relevant credential changes", async () => {
  const initial = {
    ...emptyStyle,
    sources: { roads: { type: "vector" as const, url: "https://tiles.stadiamaps.com/data.json" } },
    metadata: { "maputnik:stadia_access_token": "placeholder-one" },
  }
  const app = createApp()
  vi.spyOn(app, "saveStyle").mockImplementation(() => {})
  const fetch = vi.fn(async (url: string) => tileJSON("road", url.split("=").at(-1) ?? ""))
  vi.stubGlobal("fetch", fetch)
  app.onStyleChanged(initial, { save: false, addRevision: false })
  await app.fetchSources()
  app.onStyleChanged(
    { ...initial, sources: { roads: { ...initial.sources.roads } } },
    { save: false, addRevision: false },
  )
  await app.fetchSources()
  expect(fetch).toHaveBeenCalledTimes(1)
  app.onChangeMetadataProperty("maputnik:stadia_access_token", "placeholder-two")
  await app.fetchSources()
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "https://tiles.stadiamaps.com/data.json?api_key=placeholder-one",
    "https://tiles.stadiamaps.com/data.json?api_key=placeholder-two",
  ])
  expect(useEditorUiStore.getState().sources.roads.fields).toEqual({ road: ["placeholder-two"] })
})

it("ignores an older sprite response after changing the same atlas ID", async () => {
  const app = createApp()
  const old = deferredResponse()
  const atlasEntry = { x: 0, y: 0, width: 16, height: 16 }
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith("old.json")) return old.promise
    if (url.endsWith(".json")) return new Response(JSON.stringify({ pin: atlasEntry }))
    return { ok: true, blob: async () => new Blob(["sprite"], { type: "image/png" }) } as Response
  })
  vi.stubGlobal("fetch", fetch)
  const prior = app.updateIcons([{ id: "poi", url: "https://example.test/old" }])
  const current = app.updateIcons([{ id: "poi", url: "https://example.test/new" }])
  await current
  old.resolve(new Response(JSON.stringify({ other: atlasEntry })))
  await prior
  expect(useEditorUiStore.getState().spec.$root.sprite?.values).toEqual(["poi:pin"])
  expect(Object.keys(useEditorUiStore.getState().spritePreviews)).toEqual(["poi:pin"])
})

it("skips the fallback request when a newer font catalog supersedes a pending lookup", async () => {
  const fetch = vi.fn()
  vi.stubGlobal("fetch", fetch)
  const app = createApp()
  const stale = app.updateFonts("https://old.test/{fontstack}/{range}.pbf")
  await app.updateFonts("")
  await stale
  expect(fetch).not.toHaveBeenCalled()
})

it("does not republish unchanged draft errors", () => {
  const { setDraftErrors } = useEditorUiStore.getState()
  const listener = vi.fn()
  const unsubscribe = useEditorUiStore.subscribe(listener)
  try {
    setDraftErrors("width", [])
    setDraftErrors("width", ["Invalid width"])
    setDraftErrors("width", ["Invalid width"])
    setDraftErrors("width", ["Invalid expression"])
    setDraftErrors("width", [])
    setDraftErrors("width", [])
    expect(listener).toHaveBeenCalledTimes(3)
  } finally {
    unsubscribe()
  }
})
