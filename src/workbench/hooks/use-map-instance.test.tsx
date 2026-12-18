// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react"
import type { StyleSpecification } from "maplibre-gl"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { createElement } from "react"
import { MapResources, MapResourcesContext } from "../lib/map-resources"
import { useMapInstance } from "./use-map-instance"

const { map, constructed } = vi.hoisted(() => ({
  constructed: [] as Array<Record<string, unknown>>,
  map: {
    on: vi.fn(),
    remove: vi.fn(),
    setStyle: vi.fn(),
    jumpTo: vi.fn(),
    fire: vi.fn(),
  },
}))
vi.mock("maplibre-gl", () => ({
  Map: class {
    constructor(options: Record<string, unknown>) {
      constructed.push(options)
      return map
    }
  },
  addProtocol: vi.fn(),
  removeProtocol: vi.fn(),
}))
vi.mock("pmtiles", () => ({
  Protocol: class {
    tile = vi.fn()
  },
}))
vi.mock("../lib/maplibre-worker", () => ({}))

beforeEach(() => {
  vi.clearAllMocks()
  constructed.length = 0
})
afterEach(cleanup)

it("uses the source URL from the style for regular TileJSON", () => {
  const style: StyleSpecification = {
    version: 8,
    sources: { data: { type: "vector", url: "https://tiles.example/tilejson.json" } },
    layers: [],
  }
  renderHook(() => useMapInstance({ container: document.createElement("div"), mapStyle: style }))
  expect(constructed[0].style).toEqual(style)
})

it("restores the saved camera when the remote style arrives without resetting it for paint edits", () => {
  const container = document.createElement("div")
  const blank: StyleSpecification = { version: 8, sources: {}, layers: [] }
  const saved: StyleSpecification = {
    ...blank,
    center: [120, 30],
    zoom: 12,
    bearing: 25,
    pitch: 40,
  }
  const view = renderHook(({ mapStyle }) => useMapInstance({ container, mapStyle }), {
    initialProps: { mapStyle: blank },
  })
  view.rerender({ mapStyle: saved })
  expect(map.jumpTo).toHaveBeenCalledWith({ center: [120, 30], zoom: 12, bearing: 25, pitch: 40 })
  map.jumpTo.mockClear()
  view.rerender({ mapStyle: { ...saved, name: "Renamed" } })
  expect(map.jumpTo).not.toHaveBeenCalled()
  view.unmount()
})

import { test } from "vitest"
import mapInstanceSource from "./use-map-instance.ts?raw"
test("disables native attribution and logo for shared map chrome", () => {
  expect(mapInstanceSource).toContain("attributionControl: false")
  expect(mapInstanceSource).toContain("maplibreLogo: false")
})

it("notifies the owner on removal and ignores a late load from the removed renderer", () => {
  const onMapLoaded = vi.fn()
  const onMapRemoved = vi.fn()
  const container = document.createElement("div")
  const view = renderHook(() => useMapInstance({
    container,
    mapStyle: { version: 8, sources: {}, layers: [] },
    onMapLoaded,
    onMapRemoved,
  }))
  const load = map.on.mock.calls.find(([event]) => event === "style.load")?.[1]
  act(() => load?.())
  expect(onMapLoaded).toHaveBeenCalledExactlyOnceWith(map)
  view.unmount()
  expect(onMapRemoved).toHaveBeenCalledExactlyOnceWith(map)
  expect(map.remove).toHaveBeenCalledOnce()
  act(() => load?.())
  expect(onMapLoaded).toHaveBeenCalledTimes(1)
})

function backgroundStyle(count: number, color = "white"): StyleSpecification {
  return {
    version: 8,
    sources: {},
    layers: Array.from({ length: count }, (_, i) => ({
      id: `layer-${i}`,
      type: "background",
      paint: { "background-color": color },
    })),
  }
}

function finishStyleLoad() {
  const load = map.on.mock.calls.find(([event]) => event === "style.load")?.[1]
  act(() => load())
}

it("replaces a blank or unfinished style, then diffs edits once loaded", () => {
  const container = document.createElement("div")
  const onMapLoaded = vi.fn()
  const view = renderHook(({ mapStyle }) => useMapInstance({ container, mapStyle, onMapLoaded }), {
    initialProps: { mapStyle: backgroundStyle(0) },
  })
  finishStyleLoad()
  const first = backgroundStyle(1)
  view.rerender({ mapStyle: first })
  expect(map.setStyle).toHaveBeenLastCalledWith(first, { diff: false, validate: false })
  const pendingEdit = backgroundStyle(1, "green")
  view.rerender({ mapStyle: pendingEdit })
  expect(map.setStyle).toHaveBeenLastCalledWith(pendingEdit, { diff: false, validate: false })
  finishStyleLoad()
  const edit = backgroundStyle(1, "red")
  view.rerender({ mapStyle: edit })
  expect(map.setStyle).toHaveBeenLastCalledWith(edit, { diff: true, validate: false })
  expect(onMapLoaded).toHaveBeenCalledExactlyOnceWith(map)
  expect(constructed).toHaveLength(1)
})

it("loads large replacements directly even with shared IDs, while diffing small edits", () => {
  const container = document.createElement("div")
  const view = renderHook(({ mapStyle }) => useMapInstance({ container, mapStyle }), {
    initialProps: { mapStyle: backgroundStyle(1) },
  })
  finishStyleLoad()
  const large = backgroundStyle(384)
  view.rerender({ mapStyle: large })
  expect(map.setStyle).toHaveBeenLastCalledWith(large, { diff: false, validate: false })
  finishStyleLoad()
  const replacement: StyleSpecification = {
    ...large,
    sources: { data: { type: "vector", url: "https://tiles.example/tilejson.json" } },
    layers: large.layers.map(({ id }) => ({
      id,
      type: "line",
      source: "data",
      "source-layer": "roads",
    })),
  }
  view.rerender({ mapStyle: replacement })
  expect(map.setStyle).toHaveBeenLastCalledWith(replacement, { diff: false, validate: false })
  finishStyleLoad()
  const edit: StyleSpecification = {
    ...replacement,
    layers: [...replacement.layers, { id: "extra", type: "background" }],
  }
  view.rerender({ mapStyle: edit })
  expect(map.setStyle).toHaveBeenLastCalledWith(edit, { diff: true, validate: false })
})

it("diffs visibility and paint changes across a large group of existing layers", () => {
  const container = document.createElement("div")
  const view = renderHook(({ mapStyle }) => useMapInstance({ container, mapStyle }), {
    initialProps: { mapStyle: backgroundStyle(64) },
  })
  finishStyleLoad()
  const edit = backgroundStyle(64, "green")
  for (const layer of edit.layers) layer.layout = { visibility: "none" }
  view.rerender({ mapStyle: edit })
  expect(map.setStyle).toHaveBeenLastCalledWith(edit, { diff: true, validate: false })
})

it("ignores a stale resolution and installs only the latest prepared style", async () => {
  const container = document.createElement("div")
  const mapStyle = backgroundStyle(0)
  let resolveStale!: (style: StyleSpecification) => void
  const stale = new Promise<StyleSpecification>((resolve) => {
    resolveStale = resolve
  })
  const firstRequest = () => stale
  const prepareStyle = vi.fn((style: StyleSpecification) => ({ ...style, name: "prepared" }))
  const view = renderHook(
    ({ resolveStyle }) => useMapInstance({ container, mapStyle, resolveStyle, prepareStyle }),
    { initialProps: { resolveStyle: firstRequest } },
  )
  finishStyleLoad()
  const latest = backgroundStyle(1)
  await act(async () => view.rerender({ resolveStyle: async () => latest }))
  await act(async () => resolveStale(backgroundStyle(2)))
  expect(prepareStyle).toHaveBeenCalledExactlyOnceWith(latest, undefined, map)
  expect(map.setStyle).toHaveBeenCalledExactlyOnceWith(
    { ...latest, name: "prepared" },
    { diff: false, validate: false },
  )
})

it("restarts pending style resolution when the resource context replaces the map", async () => {
  const container = document.createElement("div")
  const mapStyle = backgroundStyle(0)
  const latest = backgroundStyle(1)
  let resolveStale!: (style: StyleSpecification) => void
  const stale = new Promise<StyleSpecification>((resolve) => {
    resolveStale = resolve
  })
  const resolveStyle = vi.fn((_signal: AbortSignal) => Promise.resolve(latest))
    .mockReturnValueOnce(stale)
  let resources = new MapResources(() => false)
  const view = renderHook(() => useMapInstance({ container, mapStyle, resolveStyle }), {
    wrapper: ({ children }) => createElement(MapResourcesContext, { value: resources }, children),
  })
  resources = new MapResources(() => false)
  await act(async () => view.rerender())
  expect(constructed).toHaveLength(2)
  expect(resolveStyle.mock.calls[0][0].aborted).toBe(true)
  await act(async () => resolveStale(backgroundStyle(2)))
  expect(map.setStyle).toHaveBeenCalledExactlyOnceWith(latest, { diff: false, validate: false })
})

it("diffs reordering but reloads when a changed tile source recreates many layers", () => {
  const container = document.createElement("div")
  const roads = (url: string): StyleSpecification => ({
    version: 8,
    sources: { roads: { type: "vector", url } },
    layers: Array.from({ length: 64 }, (_, i) => ({
      id: String(i), type: "line", source: "roads", "source-layer": "roads",
    })),
  })
  const original = "https://tiles.example/original.json"
  const view = renderHook(({ mapStyle }) => useMapInstance({ container, mapStyle }), {
    initialProps: { mapStyle: roads(original) },
  })
  finishStyleLoad()
  const reordered = roads(original)
  reordered.layers.reverse()
  view.rerender({ mapStyle: reordered })
  expect(map.setStyle).toHaveBeenLastCalledWith(reordered, { diff: true, validate: false })
  const changed = { ...reordered, sources: roads("https://tiles.example/updated.json").sources }
  view.rerender({ mapStyle: changed })
  expect(map.setStyle).toHaveBeenLastCalledWith(changed, { diff: false, validate: false })
})

it("keeps GeoJSON data-only changes incremental even for many dependent layers", () => {
  const container = document.createElement("div")
  const points = (data: string): StyleSpecification => ({
    version: 8,
    sources: { places: { type: "geojson", data } },
    layers: Array.from({ length: 64 }, (_, i) => ({
      id: String(i), type: "circle", source: "places",
    })),
  })
  const view = renderHook(({ mapStyle }) => useMapInstance({ container, mapStyle }), {
    initialProps: { mapStyle: points("https://example.com/1.geojson") },
  })
  finishStyleLoad()
  const changed = points("https://example.com/2.geojson")
  view.rerender({ mapStyle: changed })
  expect(map.setStyle).toHaveBeenLastCalledWith(changed, { diff: true, validate: false })
})
