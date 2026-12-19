// @vitest-environment jsdom
import { renderHook } from "@testing-library/react"
import type { Map as MapLibreMap } from "maplibre-gl"
import { expect, it, vi } from "vitest"
import { useFeatureHighlight } from "./map-design-highlight"
import { COMMENT_MARKER_PREFIX, type PickedFeature } from "./map-design-picking"

const feature: PickedFeature = {
  id: 1,
  source: "base",
  sourceLayer: "places",
  layer: { id: "labels" },
  properties: {},
  geometry: { type: "Point", coordinates: [0, 0] },
}

it("reads one fresh style per highlight and skips idle reads while highlighted", () => {
  const listeners = new Map<string, () => void>()
  const marker = COMMENT_MARKER_PREFIX + "pin"
  let size = 10
  let overlay: string | undefined
  const map = {
    on: (event: string, handler: () => void) => listeners.set(event, handler),
    off: (event: string, handler: () => void) => {
      if (listeners.get(event) === handler) listeners.delete(event)
    },
    getCanvas: () => document.createElement("canvas"),
    isStyleLoaded: vi.fn(() => false),
    getSource: vi.fn(() => false),
    getLayer: (id: string) => overlay === id,
    getStyle: vi.fn(() => ({
      sources: { base: { type: "vector" } },
      layers: [
        { id: "labels", type: "symbol", layout: { "text-field": "name", "text-size": size } },
        { id: marker },
      ],
    })),
    addLayer: vi.fn(({ id }: { id: string }) => {
      overlay = id
    }),
    removeLayer: vi.fn(),
  }
  const { unmount } = renderHook(() => useFeatureHighlight(map as unknown as MapLibreMap, feature))
  expect(map.getSource).not.toHaveBeenCalled()
  map.isStyleLoaded.mockReturnValue(true)
  listeners.get("idle")?.()
  expect(map.getStyle).not.toHaveBeenCalled()

  map.getSource.mockReturnValue(true)
  listeners.get("idle")?.()
  expect(map.getStyle).toHaveBeenCalledTimes(1)
  expect(map.addLayer.mock.calls[0][0]).toMatchObject({ layout: { "text-size": 13 } })
  listeners.get("idle")?.()
  expect(map.getStyle).toHaveBeenCalledTimes(1)

  overlay = undefined
  size = 20
  listeners.get("style.load")?.()
  expect(map.getStyle).toHaveBeenCalledTimes(2)
  expect(map.addLayer).toHaveBeenLastCalledWith(
    expect.objectContaining({ layout: expect.objectContaining({ "text-size": 26 }) }),
    marker,
  )
  unmount()
  expect(listeners.size).toBe(0)
  expect(map.removeLayer).toHaveBeenCalledWith(overlay)
})

it("uses temporary geometry only during hover and restores the selected feature by ID", () => {
  const sources = new Set(["base"])
  const layers = new Set<string>()
  const map = {
    on: vi.fn(), off: vi.fn(),
    getCanvas: () => document.createElement("canvas"),
    isStyleLoaded: () => true,
    getSource: (id: string) => sources.has(id),
    getLayer: (id: string) => layers.has(id),
    getStyle: () => ({ sources: { base: { type: "vector" } }, layers: [] }),
    addSource: vi.fn((id: string, _source: unknown) => sources.add(id)),
    removeSource: vi.fn((id: string) => sources.delete(id)),
    addLayer: vi.fn(({ id }: { id: string }) => layers.add(id)),
    removeLayer: vi.fn((id: string) => layers.delete(id)),
  }
  const anonymous = { ...feature, id: undefined }
  const { rerender, unmount } = renderHook(
    ({ picked, hover }: { picked: PickedFeature; hover: boolean }) =>
      useFeatureHighlight(map as unknown as MapLibreMap, picked, hover),
    { initialProps: { picked: feature, hover: false } },
  )
  rerender({ picked: anonymous, hover: true })
  expect(map.addSource).toHaveBeenCalledWith(expect.any(String), {
    type: "geojson", data: { type: "Feature", properties: {}, geometry: feature.geometry },
  })
  expect(map.addLayer).toHaveBeenLastCalledWith(expect.objectContaining({
    type: "circle", source: map.addSource.mock.calls[0][0],
  }), undefined)
  rerender({ picked: feature, hover: false })
  expect(sources).toEqual(new Set(["base"]))
  expect(map.addLayer).toHaveBeenLastCalledWith(expect.objectContaining({
    source: "base", filter: ["==", ["id"], 1],
  }), undefined)
  rerender({ picked: anonymous, hover: true })
  unmount()
  expect(layers.size).toBe(0)
  expect(sources).toEqual(new Set(["base"]))
})
