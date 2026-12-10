import { expect, it, vi } from "vitest"
import LayerWatcher from "./layerwatcher"
import { changeType } from "./layer"

it("collects many unique field values without recopying the growing value set", () => {
  const onVectorLayersChange = vi.fn()
  const onGeometryTypesChange = vi.fn()
  const watcher = new LayerWatcher({ onVectorLayersChange, onGeometryTypesChange })
  watcher._sources = { data: ["areas"] }
  const features = Array.from({ length: 12000 }, (_, id) => ({
    geometry: { type: "Polygon" },
    properties: { id },
  }))
  const map = { querySourceFeatures: () => features } as any
  const started = performance.now()
  watcher.analyzeVectorLayerFields(map)
  expect(performance.now() - started).toBeLessThan(1000)
  const first = watcher.vectorLayers
  const key = JSON.stringify(["data", "areas"])
  expect(Object.keys(first[key].id)).toHaveLength(12000)
  watcher.analyzeVectorLayerFields(map)
  expect(onVectorLayersChange).toHaveBeenCalledTimes(1)
  expect(onGeometryTypesChange).toHaveBeenCalledTimes(1)
  features.push({ geometry: { type: "Polygon" }, properties: { id: 12000 } })
  watcher.analyzeVectorLayerFields(map)
  expect(first[key].id[12000]).toBeUndefined()
  expect(watcher.vectorLayers[key].id[12000]).toEqual({})
  expect(onVectorLayersChange).toHaveBeenCalledTimes(2)
})

it("places labels inside polygons and centers text when converting a fill", () => {
  const layer = changeType(
    { id: "areas", type: "fill", source: "data", "source-layer": "areas" },
    "symbol",
  )
  expect(layer.layout).toEqual({ "symbol-placement": "point", "text-anchor": "center" })
  expect(layer).toMatchObject({ source: "data", "source-layer": "areas" })
})
