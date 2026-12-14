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

export default class LayerWatcher {
  private throttledAnalyzeVectorLayerFields
  private idleHandle: ReturnType<typeof setTimeout> | number | null = null
  private idleHandleType: "idle" | "timeout" | null = null
  private pendingIdleMap: MapLibreMap | null = null
  private sourceDefinitions?: Record<string, SourceSpecification>
  private sampledSources = new Map<string, SampledSource>()
  private geometryTypes: Record<string, string[]> = {}
  private sourceLayers: Record<string, string[]> = {}
  private fields: VectorLayers = {}

  constructor(private opts: LayerWatcherOptions = {}) {
    // Avoid running full querySourceFeatures scans synchronously during style edits or tile bursts.
    this.throttledAnalyzeVectorLayerFields = throttle(
      (map: MapLibreMap) => this.scheduleAnalyzeVectorLayerFields(map),
      5000,
      { leading: false, trailing: true },
    )
  }

  private clearIdleAnalysis() {
    if (this.idleHandle === null) {
      this.idleHandleType = null
      this.pendingIdleMap = null
      return
    }
    if (
      this.idleHandleType === "idle" &&
      typeof window !== "undefined" &&
      typeof window.cancelIdleCallback === "function"
    ) {
      window.cancelIdleCallback(this.idleHandle as number)
    } else {
      globalThis.clearTimeout(this.idleHandle)
    }
    this.idleHandle = null
    this.idleHandleType = null
    this.pendingIdleMap = null
  }

  private scheduleAnalyzeVectorLayerFields(map: MapLibreMap) {
    this.clearIdleAnalysis()
    this.pendingIdleMap = map
    const run = () => {
      const targetMap = this.pendingIdleMap
      this.idleHandle = null
      this.idleHandleType = null
      this.pendingIdleMap = null
      if (targetMap) {
        this.analyzeVectorLayerFields(targetMap)
      }
    }
    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      this.idleHandleType = "idle"
      this.idleHandle = window.requestIdleCallback(run, { timeout: 2000 })
      return
    }
    this.idleHandleType = "timeout"
    this.idleHandle = globalThis.setTimeout(run, 0)
  }

  dispose() {
    this.throttledAnalyzeVectorLayerFields.cancel?.()
    this.clearIdleAnalysis()
  }

  setSourceDefinitions(definitions: Record<string, SourceSpecification>) {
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

  analyzeMap(map: MapLibreMap) {
    this.throttledAnalyzeVectorLayerFields(map)
  }

  analyzeVectorLayerFields(map: MapLibreMap) {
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
        const layer = previousLayers?.get(sourceLayer) ?? {
          samples: new Map<string, Set<string>>(),
          properties: {},
          geometryTypes: [],
        }
        const types = new Set<string>()
        let changed = false
        for (const feature of map.querySourceFeatures(id, { sourceLayer })) {
          const type = feature.geometry?.type.replace(/^Multi/, "")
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
      }
      sources.set(id, { runtime, definition, layers })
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
