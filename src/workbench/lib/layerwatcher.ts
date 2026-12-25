import throttle from "lodash.throttle"
import isEqual from "lodash.isequal"
import type { Map as MapLibreMap, SourceSpecification } from "maplibre-gl"
import {
  FIELD_SAMPLE_LIMIT,
  vectorLayerKey,
  type VectorLayerProperties,
  type VectorLayers,
} from "./layer-fields"

export type LayerWatcherOptions = {
  onGeometryTypesChange?: (types: Record<string, string[]>) => void
  onSourcesChange?: (sources: Record<string, string[]>) => void
  onVectorLayersChange?: (vectorLayers: VectorLayers) => void
}

type SampledLayer = {
  samples: Map<string, Set<string>>
  properties: VectorLayerProperties
  geometryTypes: string[]
}

type SampledSource = {
  runtime: object
  definition?: SourceSpecification
  layers: Map<string, SampledLayer>
}

// MapLibre's geometry getter decodes and projects every vertex. Vector tiles
// already encode the base type shared by single and multipart geometries.
const tileGeometryTypes = [undefined, "Point", "LineString", "Polygon"]

export default class LayerWatcher {
  readonly analyzeMap = throttle(
    (map: MapLibreMap) => this.scheduleAnalyzeVectorLayerFields(map),
    5000,
    { leading: false },
  )
  private cancelAnalysis?: () => void
  private sourceDefinitions?: Record<string, SourceSpecification>
  private sampledSources = new Map<string, SampledSource>()
  private geometryTypes: Record<string, string[]> = {}
  private sourceLayers: Record<string, string[]> = {}
  private fields: VectorLayers = {}

  constructor(private opts: LayerWatcherOptions = {}) {}

  private scheduleAnalyzeVectorLayerFields(map: MapLibreMap) {
    this.cancelAnalysis?.()
    let scan = this.scanVectorLayers(map)
    let cancelPending: (() => void) | undefined

    const schedule = () => {
      if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
        const handle = window.requestIdleCallback(run, { timeout: 2000 })
        cancelPending = () => window.cancelIdleCallback(handle)
      } else {
        const handle = globalThis.setTimeout(run, 0)
        cancelPending = () => globalThis.clearTimeout(handle)
      }
    }

    const run = (deadline?: IdleDeadline) => {
      if (this.cancelAnalysis !== cancel || map.isMoving()) return
      const end = performance.now() + Math.min(4, deadline?.timeRemaining() ?? 4)
      // A single query is synchronous. Never start a second layer in this
      // callback, and yield between batches of features from dense layers.
      do {
        const step = scan.next()
        if (step.done) {
          cancel()
          return
        }
        if (step.value === "layer") break
      } while (performance.now() < end)
      schedule()
    }

    const pause = () => {
      cancelPending?.()
      // Discard the old viewport, including any partially sampled layer.
      scan = this.scanVectorLayers(map)
    }
    const resume = () => {
      cancelPending?.()
      const handle = globalThis.setTimeout(schedule, 200)
      cancelPending = () => globalThis.clearTimeout(handle)
    }
    const cancel = () => {
      cancelPending?.()
      map.off("movestart", pause)
      map.off("moveend", resume)
      this.cancelAnalysis = undefined
    }
    this.cancelAnalysis = cancel
    map.on("movestart", pause)
    map.on("moveend", resume)
    if (!map.isMoving()) schedule()
  }

  dispose() {
    this.analyzeMap.cancel()
    this.cancelAnalysis?.()
  }

  setSourceDefinitions(definitions: Record<string, SourceSpecification>) {
    if (!isEqual(this.sourceDefinitions, definitions)) this.cancelAnalysis?.()
    this.sourceDefinitions = definitions
    let removed = false
    for (const [id, source] of this.sampledSources) {
      if (!isEqual(definitions[id], source.definition)) {
        this.sampledSources.delete(id)
        removed = true
      }
    }
    if (removed) this.publish()
  }

  analyzeVectorLayerFields(map: MapLibreMap) {
    const scan = this.scanVectorLayers(map)
    while (!scan.next().done) {
      // Explicit callers request an immediate snapshot.
    }
  }

  private *scanVectorLayers(map: MapLibreMap) {
    const sources = new Map<string, SampledSource>()
    for (const [id, manager] of Object.entries(map.style?.tileManagers ?? {})) {
      const runtime = manager._source
      const layerIds = runtime.vectorLayerIds
      if (!layerIds?.length) continue
      const definition = runtime.serialize?.() as SourceSpecification | undefined
      if (this.sourceDefinitions && !isEqual(this.sourceDefinitions[id], definition)) continue

      const previous = this.sampledSources.get(id)
      const previousLayers =
        previous?.runtime === runtime && isEqual(previous.definition, definition)
          ? previous.layers
          : undefined
      const layers = new Map<string, SampledLayer>()
      for (const sourceLayer of layerIds) {
        if (map.style?.tileManagers[id]?._source !== runtime) return
        const prior = previousLayers?.get(sourceLayer)
        const layer: SampledLayer = {
          samples: new Map(),
          properties: prior?.properties ?? {},
          geometryTypes: [],
        }
        // Do not leak partial samples into a subsequent pass after cancellation.
        if (prior) {
          for (const [name, values] of prior.samples) layer.samples.set(name, new Set(values))
        }
        const types = new Set<string>()
        let changed = false
        const features = map.querySourceFeatures(id, { sourceLayer })
        yield "batch"
        for (let index = 0; index < features.length; index++) {
          if (index > 0 && index % 256 === 0) yield "batch"
          const feature = features[index]
          const type = tileGeometryTypes[feature._vectorTileFeature?.type] ??
            feature.geometry?.type.replace(/^Multi/, "")
          if (type) types.add(type)
          const properties = feature.properties ?? {}
          for (const name of Object.keys(properties)) {
            let samples = layer.samples.get(name)
            if (!samples) {
              samples = new Set()
              layer.samples.set(name, samples)
              changed = true
            }
            if (samples.size >= FIELD_SAMPLE_LIMIT) continue
            const value = properties[name]
            if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
              const previousCount = samples.size
              samples.add(String(value))
              changed ||= samples.size !== previousCount
            }
          }
        }
        if (changed) {
          layer.properties = Object.fromEntries(
            Array.from(layer.samples, ([name, samples]) => [
              name,
              Object.fromEntries(Array.from(samples, (value) => [value, {}])),
            ]),
          )
        }
        layer.geometryTypes = [...types]
        layers.set(sourceLayer, layer)
        yield "layer"
      }
      sources.set(id, { runtime, definition, layers })
    }
    for (const [id, source] of sources) {
      if (map.style?.tileManagers[id]?._source !== source.runtime) return
    }
    this.sampledSources = sources
    this.publish()
  }

  private publish() {
    const sources: Record<string, string[]> = Object.create(null)
    const types: Record<string, string[]> = {}
    const fields: VectorLayers = {}
    for (const [id, source] of this.sampledSources) {
      sources[id] = [...source.layers.keys()]
      for (const [layerId, layer] of source.layers) {
        const key = vectorLayerKey(id, layerId)
        if (layer.geometryTypes.length) types[key] = layer.geometryTypes
        fields[key] = layer.properties
      }
    }
    if (!isEqual(this.sourceLayers, sources)) {
      this.sourceLayers = sources
      this.opts.onSourcesChange?.(sources)
    }
    if (!isEqual(this.geometryTypes, types)) {
      this.geometryTypes = types
      this.opts.onGeometryTypesChange?.(types)
    }
    if (
      Object.keys(this.fields).length !== Object.keys(fields).length ||
      Object.entries(fields).some(([key, value]) => this.fields[key] !== value)
    ) {
      this.fields = fields
      this.opts.onVectorLayersChange?.(fields)
    }
  }

  get sources() {
    return this.sourceLayers
  }

  get vectorLayers() {
    return this.fields
  }
}
