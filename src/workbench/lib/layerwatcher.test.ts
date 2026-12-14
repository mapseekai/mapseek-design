import { expect, it, vi } from "vitest"
import LayerWatcher from "./layerwatcher"
import { changeType } from "./layer"

it("bounds samples without losing late fields and clears removed or replaced sources", () => {
  const onVectorLayersChange = vi.fn()
  const watcher = new LayerWatcher({ onVectorLayersChange })
  const source = { vectorLayerIds: ["areas"] }
  const tileManagers = { data: { _source: source } }
  let features: { properties: Record<string, string | number> }[] = [{ properties: { id: 0 } }]
  const map = {
    style: { tileManagers },
    querySourceFeatures: () => features,
  } as unknown as Parameters<LayerWatcher["analyzeVectorLayerFields"]>[0]
  const sample = () => {
    watcher.analyzeMap(map)
    watcher.analyzeVectorLayerFields(map)
  }
  const key = JSON.stringify(["data", "areas"])
  for (let batch = 0; batch < 4; batch++) {
    features = Array.from({ length: 6000 }, (_, index) => ({
      properties: { id: batch * 6000 + index },
    }))
    sample()
    expect(Object.keys(watcher.vectorLayers[key].id)).toHaveLength(24)
  }
  expect(onVectorLayersChange).toHaveBeenCalledTimes(1)
  expect(watcher.vectorLayers).not.toHaveProperty("areas")
  const first = watcher.vectorLayers
  features.push({ properties: { id: 30000, late: "new" } })
  sample()
  expect(first[key].late).toBeUndefined()
  expect(watcher.vectorLayers[key].late).toEqual({ new: {} })
  expect(onVectorLayersChange).toHaveBeenCalledTimes(2)

  tileManagers.data = { _source: { ...source } }
  features = [{ properties: { id: 40000 } }]
  sample()
  expect(watcher.vectorLayers[key]).toEqual({ id: { 40000: {} } })

  Reflect.deleteProperty(tileManagers, "data")
  sample()
  expect(watcher.vectorLayers).toEqual({})
  watcher.dispose()
})

it("clears fields as soon as the edited source version changes", () => {
  const watcher = new LayerWatcher()
  const makeDefinition = (url: string) => ({ type: "vector" as const, url })
  const previous = makeDefinition("https://example.test/previous")
  const next = makeDefinition("https://example.test/next")
  let definition = previous
  let properties: Record<string, boolean> = { old: true }
  const map = {
    style: { tileManagers: { data: { _source: {
      vectorLayerIds: ["roads"],
      serialize: () => definition,
    } } } },
    querySourceFeatures: () => [{ properties }],
  } as unknown as Parameters<LayerWatcher["analyzeVectorLayerFields"]>[0]

  watcher.setSourceDefinitions({ data: previous })
  watcher.analyzeVectorLayerFields(map)
  const key = JSON.stringify(["data", "roads"])
  expect(Object.keys(watcher.vectorLayers[key])).toEqual(["old"])

  watcher.setSourceDefinitions({ data: next })
  expect(watcher.vectorLayers).toEqual({})
  watcher.analyzeVectorLayerFields(map)
  expect(watcher.vectorLayers).toEqual({})

  definition = next
  properties = { current: true }
  watcher.analyzeVectorLayerFields(map)
  expect(Object.keys(watcher.vectorLayers[key])).toEqual(["current"])
})

it("places labels inside polygons and centers text when converting a fill", () => {
  const layer = changeType(
    { id: "areas", type: "fill", source: "data", "source-layer": "areas" },
    "symbol",
  )
  expect(layer.layout).toEqual({ "symbol-placement": "point", "text-anchor": "center" })
  expect(layer).toMatchObject({ source: "data", "source-layer": "areas" })
})
