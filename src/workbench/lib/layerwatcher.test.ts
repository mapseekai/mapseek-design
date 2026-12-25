import { afterEach, expect, it, vi } from "vitest"
import LayerWatcher from "./layerwatcher"
import { changeType } from "./layer"

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function samplingFixture() {
  vi.useFakeTimers()
  const events = new Map<string, () => void>()
  let moving = false
  const query = vi.fn(() => [{ properties: { name: "current" } }])
  const runtime = { vectorLayerIds: ["buildings", "roads"] }
  const manager = { _source: runtime }
  const map = {
    style: { tileManagers: { city: manager } },
    querySourceFeatures: query,
    isMoving: () => moving,
    on: (name: string, fn: () => void) => events.set(name, fn),
    off: (name: string) => events.delete(name),
  } as unknown as Parameters<LayerWatcher["analyzeMap"]>[0]
  const publish = vi.fn()
  const watcher = new LayerWatcher({ onVectorLayersChange: publish })
  const move = (active: boolean) => {
    moving = active
    events.get(active ? "movestart" : "moveend")?.()
  }
  watcher.analyzeMap(map)
  return { watcher, query, move, events, publish, manager }
}

it("waits for motion to finish, splits dense layers and discards a partial viewport", () => {
  const callbacks = new Set<IdleRequestCallback>()
  vi.stubGlobal("window", {
    requestIdleCallback: (fn: IdleRequestCallback) => { callbacks.add(fn); return fn },
    cancelIdleCallback: (fn: IdleRequestCallback) => callbacks.delete(fn),
  })
  const tick = () => {
    const [fn] = callbacks
    callbacks.delete(fn)
    fn({ timeRemaining: () => 0, didTimeout: true })
  }
  const { watcher, query, move, events, publish } = samplingFixture()
  const read = vi.fn(() => ({ name: "stale" }))
  query.mockReturnValueOnce(Array.from({ length: 600 }, () => ({ get properties() { return read() } })))
  move(true)
  vi.advanceTimersByTime(5000)
  expect(callbacks.size).toBe(0)
  move(false)
  vi.advanceTimersByTime(200)
  tick()
  tick()
  expect(read).toHaveBeenCalledTimes(256)
  expect(query).toHaveBeenCalledOnce()
  expect(publish).not.toHaveBeenCalled()
  move(true)
  expect(callbacks.size).toBe(0)
  move(false)
  vi.advanceTimersByTime(200)
  for (let i = 0; i < 8 && callbacks.size; i++) tick()
  expect(query).toHaveBeenCalledTimes(3)
  expect(publish).toHaveBeenCalledOnce()
  expect(watcher.vectorLayers[JSON.stringify(["city", "buildings"])].name).toEqual({ current: {} })
  expect(watcher.sources.city).toEqual(["buildings", "roads"])
  expect(events.size).toBe(0)
  expect(callbacks.size).toBe(0)
})

it.each(["dispose", "replace", "definition"] as const)("drops stale timeout work on %s", (action) => {
  const { watcher, manager, query, events, publish } = samplingFixture()
  vi.advanceTimersByTime(5001)
  expect(query).toHaveBeenCalledOnce()
  if (action === "dispose") watcher.dispose()
  if (action === "replace") manager._source = { ...manager._source }
  if (action === "definition") watcher.setSourceDefinitions({})
  vi.runAllTimers()
  expect(publish).not.toHaveBeenCalled()
  expect(query).toHaveBeenCalledOnce()
  expect(events.size).toBe(0)
})

it("samples tile geometry types without decoding coordinates and falls back for GeoJSON", () => {
  const onGeometryTypesChange = vi.fn()
  const watcher = new LayerWatcher({ onGeometryTypesChange })
  const decode = vi.fn(() => ({ type: "Polygon" }))
  const features = Array.from({ length: 6000 }, (_, i) => ({
    _vectorTileFeature: { type: i % 3 + 1 },
    get geometry() { return decode() },
  }))
  const map = {
    style: { tileManagers: { data: { _source: { vectorLayerIds: ["mixed"] } } } },
    querySourceFeatures: () => [...features, { geometry: { type: "MultiPolygon" } }, { geometry: { type: "GeometryCollection" } }],
  } as unknown as Parameters<LayerWatcher["analyzeVectorLayerFields"]>[0]
  watcher.analyzeVectorLayerFields(map)
  expect(decode).not.toHaveBeenCalled()
  expect(onGeometryTypesChange).toHaveBeenCalledWith({
    [JSON.stringify(["data", "mixed"])]: ["Point", "LineString", "Polygon", "GeometryCollection"],
  })
})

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
