// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react"
import type { StyleSpecification } from "maplibre-gl"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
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
