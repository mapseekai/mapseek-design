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
