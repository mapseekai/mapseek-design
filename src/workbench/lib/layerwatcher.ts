import throttle from "lodash.throttle"
import isEqual from "lodash.isequal"
import { type Map } from "maplibre-gl"

export type LayerWatcherOptions = {
  onGeometryTypesChange?: (types: Record<string, string[]>) => void
  onSourcesChange?: (sources: { [sourceId: string]: string[] }) => void
  onVectorLayersChange?: (vectorLayers: {
    [vectorLayerId: string]: { [propertyName: string]: { [propertyValue: string]: {} } }
  }) => void
}

/** Listens to map events to build up a store of available vector
 * layers contained in the tiles */
export default class LayerWatcher {
  onGeometryTypesChange: (types: Record<string, string[]>) => void
  onSourcesChange: (sources: { [sourceId: string]: string[] }) => void
  onVectorLayersChange: (vectorLayers: {
    [vectorLayerId: string]: { [propertyName: string]: { [propertyValue: string]: {} } }
  }) => void
  throttledAnalyzeVectorLayerFields: ((map: Map) => void) & { cancel?: () => void }
  private idleHandle: ReturnType<typeof setTimeout> | number | null = null
  private idleHandleType: "idle" | "timeout" | null = null
  private pendingIdleMap: Map | null = null
  _geometryTypes: Record<string, string[]> = {}
  _sources: { [sourceId: string]: string[] }
  _vectorLayers: {
    [vectorLayerId: string]: { [propertyName: string]: { [propertyValue: string]: {} } }
  }

  constructor(opts: LayerWatcherOptions = {}) {
    this.onGeometryTypesChange = opts.onGeometryTypesChange || (() => {})
    this.onSourcesChange = opts.onSourcesChange || (() => {})
    this.onVectorLayersChange = opts.onVectorLayersChange || (() => {})

    this._sources = {}
    this._vectorLayers = {}

    // Avoid running full querySourceFeatures scans synchronously during style edits or tile bursts.
    this.throttledAnalyzeVectorLayerFields = throttle(
      (map: Map) => this.scheduleAnalyzeVectorLayerFields(map),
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

  private scheduleAnalyzeVectorLayerFields(map: Map) {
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

  analyzeMap(map: Map) {
    const previousSources = { ...this._sources }

    for (const sourceId of Object.keys(map.style.tileManagers)) {
      //NOTE: This heavily depends on the internal API of Maplibre GL
      //so this breaks between Maplibre GL JS releases
      this._sources[sourceId] = map.style.tileManagers[sourceId]._source.vectorLayerIds as string[]
    }

    if (!isEqual(previousSources, this._sources)) {
      this.onSourcesChange(this._sources)
    }

    this.throttledAnalyzeVectorLayerFields(map)
  }

  analyzeVectorLayerFields(map: Map) {
    const previousVectorLayers = this._vectorLayers
    this._vectorLayers = { ...previousVectorLayers }

    const geometryTypes: Record<string, string[]> = {}
    Object.keys(this._sources).forEach((sourceId) => {
      ;(this._sources[sourceId] || []).forEach((vectorLayerId) => {
        const key = JSON.stringify([sourceId, vectorLayerId])
        const knownProperties = Object.fromEntries(
          Object.entries(this._vectorLayers[key] ?? {}).map(([name, values]) => [
            name,
            { ...values },
          ]),
        )
        const params = { sourceLayer: vectorLayerId }
        map.querySourceFeatures(sourceId, params as any).forEach((feature) => {
          const types = (geometryTypes[key] ??= [])
          const type = feature.geometry?.type.replace(/^Multi/, "")
          if (type && !types.includes(type)) types.push(type)
          Object.keys(feature.properties).forEach((propertyName) => {
            const knownPropertyValues = (knownProperties[propertyName] ??= {})
            knownPropertyValues[feature.properties[propertyName]] = {}
            knownProperties[propertyName] = knownPropertyValues
          })
        })

        this._vectorLayers[key] = knownProperties
        this._vectorLayers[vectorLayerId] = knownProperties
      })
    })

    if (!isEqual(this._geometryTypes, geometryTypes)) {
      this._geometryTypes = geometryTypes
      this.onGeometryTypesChange(geometryTypes)
    }
    if (!isEqual(previousVectorLayers, this._vectorLayers)) {
      this.onVectorLayersChange(this._vectorLayers)
    }
  }

  /** Access all known sources and their vector tile ids */
  get sources() {
    return this._sources
  }

  get vectorLayers() {
    return this._vectorLayers
  }
}
