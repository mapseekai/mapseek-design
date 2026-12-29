// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { addProtocol, removeProtocol, type StyleSpecification } from "maplibre-gl"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { createElement } from "react"
import { MapResources, MapResourcesContext } from "../lib/map-resources"
import type { WorkbenchRendering } from "../index"
import { useMapInstance } from "./use-map-instance"
import { applyPaintEdit } from "../lib/apply-paint-edit"
import { labelRenderStyle, LABEL_DEDUP_KEY } from "../lib/label-deduplication"

const { map, constructed, construct } = vi.hoisted(() => ({
  construct: vi.fn(),
  constructed: [] as Array<Record<string, unknown>>,
  map: {
    on: vi.fn(),
    getCenter: vi.fn(() => ({ lng: 120, lat: 30 })),
    getZoom: vi.fn(() => 12),
    remove: vi.fn(),
    setStyle: vi.fn(),
    getLayer: vi.fn(() => ({})),
    setPaintProperty: vi.fn(),
    jumpTo: vi.fn(),
    fire: vi.fn(),
  },
}))
vi.mock("maplibre-gl", () => ({
  Map: class {
    constructor(options: Record<string, unknown>) {
      construct()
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
  expect(constructed[0]).toMatchObject({ style, attributionControl: false, maplibreLogo: false })
})

it("reports fractional zoom levels during a gesture and ignores events after removal", () => {
  const container = document.createElement("div")
  const mapStyle: StyleSpecification = { version: 8, sources: {}, layers: [] }
  const onChange = vi.fn()
  const view = renderHook(() => useMapInstance({ container, mapStyle, onChange }))
  const zoom = map.on.mock.calls.find(([event]) => event === "zoom")?.[1]
  const zoomEnd = map.on.mock.calls.find(([event]) => event === "zoomend")?.[1]
  map.getZoom.mockReturnValueOnce(12.25).mockReturnValueOnce(12.8).mockReturnValueOnce(13)
  act(() => zoom())
  act(() => zoom())
  expect(onChange.mock.calls.map(([camera]) => camera.zoom)).toEqual([12, 12.25, 12.8])
  act(() => zoomEnd())
  expect(onChange).toHaveBeenLastCalledWith({ center: { lng: 120, lat: 30 }, zoom: 13 })
  view.unmount()
  act(() => zoom())
  expect(onChange).toHaveBeenCalledTimes(4)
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

it("applies debug options to replacement maps and accepts false on updates", () => {
  const mapStyle = backgroundStyle(1)
  const view = renderHook(({ container, showTileBoundaries }) =>
    useMapInstance({ container, mapStyle, options: { showTileBoundaries } }), {
    initialProps: { container: document.createElement("div"), showTileBoundaries: true },
  })
  expect(map).toHaveProperty("showTileBoundaries", true)
  Reflect.deleteProperty(map, "showTileBoundaries")
  const container = document.createElement("div")
  view.rerender({ container, showTileBoundaries: true })
  expect(map).toHaveProperty("showTileBoundaries", true)
  view.rerender({ container, showTileBoundaries: false })
  expect(map).toHaveProperty("showTileBoundaries", false)
  Reflect.deleteProperty(map, "showTileBoundaries")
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

it("composes map options, host rendering and metadata sharing while leaving the editable URL intact", async () => {
  const container = document.createElement("div")
  const url = "https://tiles.example/source"
  const resources = new MapResources(original => original === url)
  const mapStyle = { ...backgroundStyle(2), sources: { roads: { type: "vector" as const, url } } }
  const options = {
    transformRequest: () => ({ url: "https://proxy.example/source", headers: { accept: "application/json" } }),
  }
  const detach = vi.fn()
  const rendering: WorkbenchRendering = {
    onMap: vi.fn(() => detach),
    async transformRequest(target, type) {
      if (type === "Source") return { url: target + "/resolved", headers: { "x-scope": "test" } }
    },
    async resolveStyle(copy, context) {
      const request = await context.transformRequest(url, "Source")
      copy.sources.roads = { type: "vector", url: request.url }
      return copy
    },
  }
  const onSourcesResolved = vi.fn()
  const view = renderHook(({ style }) => useMapInstance({
    container, mapStyle: style, rendering, options, onSourcesResolved, applyStylePatch: applyPaintEdit,
  }), {
    initialProps: { style: mapStyle },
    wrapper: ({ children }) => createElement(MapResourcesContext, { value: resources }, children),
  })
  await waitFor(() => expect(map.setStyle).toHaveBeenCalledOnce())
  const transform = constructed[0].transformRequest as NonNullable<import("maplibre-gl").MapOptions["transformRequest"]>
  expect(await transform(url, "Source")).toEqual({
    url: resources.protocol + "://https://proxy.example/source/resolved",
    headers: { accept: "application/json", "x-scope": "test" },
  })
  expect(await transform(url, "Tile")).toEqual(options.transformRequest())
  expect(map.setStyle.mock.calls[0][0].sources.roads.url).toBe("https://proxy.example/source/resolved")
  expect(onSourcesResolved).toHaveBeenCalledWith(map.setStyle.mock.calls[0][0].sources)
  expect(mapStyle.sources.roads.url).toBe(url)
  finishStyleLoad()
  const layers = [...mapStyle.layers]
  layers[1] = backgroundStyle(2, "red").layers[1]
  await act(async () => view.rerender({ style: { ...mapStyle, layers } }))
  expect(map.setPaintProperty).toHaveBeenCalledWith("layer-1", "background-color", "red")
  expect(map.setStyle).toHaveBeenCalledOnce()
  expect(rendering.onMap).toHaveBeenCalledExactlyOnceWith(map)
  view.unmount()
  expect(detach).toHaveBeenCalledOnce()
})

it("ignores late request failures after edits and aborts pending map requests on disposal", async () => {
  const container = document.createElement("div")
  const failed = vi.fn()
  let fail!: (error: Error) => void
  let pending!: AbortSignal
  const rendering: WorkbenchRendering = {
    transformRequest(_url, _type, signal) {
      pending = signal
      return new Promise((_, reject) => { fail = reject })
    },
  }
  const view = renderHook(({ mapStyle }) => useMapInstance({
    container, mapStyle, rendering, onRenderFailure: failed,
  }), { initialProps: { mapStyle: backgroundStyle(1) } })
  const transform = constructed[0].transformRequest as NonNullable<import("maplibre-gl").MapOptions["transformRequest"]>
  const old = transform("https://tiles.example/one", "Tile")
  await waitFor(() => expect(pending).toBeDefined())
  view.rerender({ mapStyle: backgroundStyle(1, "red") })
  fail(new Error("stale"))
  await expect(old).rejects.toThrow("stale")
  expect(failed).not.toHaveBeenCalledWith(true)
  view.unmount()
  expect(pending.aborted).toBe(true)
})

it("cancels stale renders and reloads identical URLs on scope change and retry without resetting the camera", async () => {
  const container = document.createElement("div")
  const mapStyle = { ...backgroundStyle(1), center: [1, 2] as [number, number], zoom: 4 }
  const failed = vi.fn()
  let rejectStale!: (reason: Error) => void
  const stale = new Promise<StyleSpecification>((_, reject) => { rejectStale = reject })
  const resolveStyle = vi.fn<NonNullable<WorkbenchRendering["resolveStyle"]>>()
    .mockReturnValueOnce(stale)
    .mockRejectedValueOnce(new Error("unavailable"))
    .mockImplementation(style => style)
  const rendering = { resolveStyle }
  const view = renderHook(({ renderGeneration, retry }) => useMapInstance({
    container, mapStyle, rendering, renderGeneration, retry, onRenderFailure: failed,
  }), { initialProps: { renderGeneration: 0, retry: 0 } })
  const first = resolveStyle.mock.calls[0][1]
  await act(async () => view.rerender({ renderGeneration: 1, retry: 0 }))
  expect(first.signal.aborted).toBe(true)
  expect(failed).toHaveBeenLastCalledWith(true)
  await act(async () => view.rerender({ renderGeneration: 1, retry: 1 }))
  expect(failed).toHaveBeenLastCalledWith(false)
  await act(async () => rejectStale(new Error("old scope")))
  expect(failed.mock.calls.filter(([value]) => value)).toHaveLength(1)
  expect(map.setStyle).toHaveBeenLastCalledWith(mapStyle, { diff: false, validate: false })
  finishStyleLoad()
  map.jumpTo.mockClear()
  map.setStyle.mockClear()
  let complete!: (style: StyleSpecification) => void
  resolveStyle.mockImplementationOnce(() => new Promise(resolve => { complete = resolve }))
  view.rerender({ renderGeneration: 2, retry: 1 })
  finishStyleLoad()
  await act(async () => complete(mapStyle))
  expect(map.setStyle).toHaveBeenLastCalledWith(mapStyle, { diff: false, validate: false })
  expect(map.jumpTo).not.toHaveBeenCalled()
  expect(constructed).toHaveLength(1)
  const last = resolveStyle.mock.calls.at(-1)?.[1]
  view.unmount()
  expect(last?.signal.aborted).toBe(true)
})

it("resets omitted zoom bounds in the rendered diff without modifying the draft", () => {
  const container = document.createElement("div")
  const original = backgroundStyle(2)
  const restricted = {
    ...original, layers: [
      { ...original.layers[0], minzoom: 0.4 },
      { ...original.layers[1], minzoom: 3, maxzoom: 16 },
    ],
  }
  const view = renderHook(({ mapStyle }) => useMapInstance({ container, mapStyle, prepareStyle: labelRenderStyle }), {
    initialProps: { mapStyle: original },
  })
  finishStyleLoad()
  view.rerender({ mapStyle: restricted })
  const reset = { ...original, layers: [{ ...original.layers[1], minzoom: 3 }, original.layers[0]] }
  view.rerender({ mapStyle: reset })
  expect(map.setStyle).toHaveBeenLastCalledWith({
    ...reset, layers: [{ ...reset.layers[0], maxzoom: 24 }, { ...reset.layers[1], minzoom: 0 }],
  }, { diff: true, validate: false })
  expect(reset.layers[0]).not.toHaveProperty("maxzoom")
  expect(reset.layers[1]).not.toHaveProperty("minzoom")
  view.rerender({ mapStyle: restricted })
  expect(map.setStyle).toHaveBeenLastCalledWith(restricted, { diff: true, validate: false })
})

it("patches individual paint previews and undo, keeping full style changes on the normal path", () => {
  const container = document.createElement("div")
  const original = backgroundStyle(384)
  const edit = (index: number, color: string): StyleSpecification => {
    const layers = original.layers.slice()
    layers[index] = { id: layers[index].id, type: "background", paint: { "background-color": color } }
    return { ...original, layers }
  }
  const view = renderHook(({ mapStyle }) => useMapInstance({
    container, mapStyle, prepareStyle: labelRenderStyle, applyStylePatch: applyPaintEdit,
  }), { initialProps: { mapStyle: original } })
  view.rerender({ mapStyle: edit(10, "red") })
  expect(map.setStyle).toHaveBeenCalledOnce()
  expect(map.setPaintProperty).not.toHaveBeenCalled()
  finishStyleLoad()
  map.setStyle.mockClear()
  view.rerender({ mapStyle: edit(10, "blue") })
  view.rerender({ mapStyle: edit(10, "blue") })
  view.rerender({ mapStyle: original })
  view.rerender({ mapStyle: edit(20, "green") })
  expect(map.setPaintProperty.mock.calls).toEqual([
    ["layer-10", "background-color", "blue"],
    ["layer-10", "background-color", "white"],
    ["layer-20", "background-color", "green"],
  ])
  expect(map.setStyle).not.toHaveBeenCalled()
  const changed = { ...edit(20, "red"), center: [2, 3] as [number, number] }
  view.rerender({ mapStyle: changed })
  expect(map.setStyle).toHaveBeenCalledExactlyOnceWith(changed, { diff: true, validate: false })
  expect(map.jumpTo).toHaveBeenCalledOnce()
})

it("falls back before mutating compound, removed or deduplicated paint", () => {
  const original = backgroundStyle(2)
  const runtime = map as unknown as Parameters<typeof applyPaintEdit>[0]
  for (const layer of [
    { id: "layer-0", type: "background" },
    { id: "layer-0", type: "background", paint: { "background-opacity": 0.5, "background-color": "blue" } },
    { id: "layer-0", type: "background", layout: { visibility: "none" }, paint: { "background-color": "blue" } },
  ] satisfies StyleSpecification["layers"]) {
    expect(applyPaintEdit(runtime, original, { ...original, layers: [layer, original.layers[1]] })).toBe(false)
  }
  const labels = (opacity: number): StyleSpecification => ({
    version: 8, sources: {}, layers: [{
      id: "labels", type: "symbol", source: "areas", metadata: { [LABEL_DEDUP_KEY]: { enabled: true } },
      paint: { "text-opacity": opacity },
    }],
  })
  expect(applyPaintEdit(runtime, labels(0), labels(1))).toBe(false)
  expect(map.setPaintProperty).not.toHaveBeenCalled()
})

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

it.each([31, 32, 33])("handles %i replaced layers while removing a zoom bound", count => {
  const container = document.createElement("div")
  const original = backgroundStyle(34)
  original.layers[0].minzoom = 4
  const view = renderHook(({ mapStyle }) => useMapInstance({ container, mapStyle }), {
    initialProps: { mapStyle: original },
  })
  finishStyleLoad()
  const next = backgroundStyle(34)
  for (let i = 1; i <= count; i++) next.layers[i].id = `new-${i}`
  view.rerender({ mapStyle: next })
  const [rendered, options] = map.setStyle.mock.calls[0]
  expect(options.diff).toBe(count < 32)
  expect(rendered.layers[0].minzoom).toBe(count < 32 ? 0 : undefined)
  expect(next.layers[0]).not.toHaveProperty("minzoom")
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

it.each(["prepare", "construct", "remove"])("releases both protocols on %s failure", stage => {
  const resources = new MapResources(() => false)
  const container = document.createElement("div")
  const fail = () => { throw new Error(stage) }
  if (stage === "construct") construct.mockImplementationOnce(fail)
  expect(() => {
    const view = renderHook(() => useMapInstance({
      container, mapStyle: { version: 8, sources: {}, layers: [] },
      prepareStyle: stage === "prepare" ? fail : undefined,
      onMapRemoved: stage === "remove" ? fail : undefined,
    }), { wrapper: ({ children }) => createElement(MapResourcesContext, { value: resources }, children) })
    view.unmount()
  }).toThrow(stage)
  expect(removeProtocol).toHaveBeenCalledWith(resources.protocol)
  expect(removeProtocol).toHaveBeenCalledWith("pmtiles")
  expect(map.remove).toHaveBeenCalledTimes(stage === "remove" ? 1 : 0)
})

it("keeps the shared protocol until the final map is removed", () => {
  const mount = () => {
    const container = document.createElement("div")
    return renderHook(() => useMapInstance({ container, mapStyle: { version: 8, sources: {}, layers: [] } }))
  }
  const first = mount()
  const second = mount()
  expect(addProtocol).toHaveBeenCalledOnce()
  first.unmount()
  expect(removeProtocol).not.toHaveBeenCalled()
  second.unmount()
  expect(removeProtocol).toHaveBeenCalledExactlyOnceWith("pmtiles")
})
