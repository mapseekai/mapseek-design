import isEqual from "lodash.isequal"
import cloneDeep from "lodash.clonedeep"
import { renderContext, type WorkbenchRendering } from "../lib/workbench-rendering"
import "../lib/maplibre-worker"
import { MapResourcesContext } from "../lib/map-resources"
import { useContext, useEffectEvent, useEffect, useRef, useState } from "react"
import * as MapLibreGl from "maplibre-gl"
import {
  type Map as MapLibreMap,
  type MapOptions,
  type RequestParameters,
  type ResourceType,
  type StyleSpecification,
} from "maplibre-gl"
import { Protocol } from "pmtiles"

let pmtilesProtocolUsers = 0

const acquirePmtilesProtocol = () => {
  if (pmtilesProtocolUsers === 0) {
    const pmtilesProtocol = new Protocol({ metadata: true })
    MapLibreGl.addProtocol("pmtiles", pmtilesProtocol.tile)
  }

  pmtilesProtocolUsers += 1

  return () => {
    pmtilesProtocolUsers -= 1

    if (pmtilesProtocolUsers === 0) {
      MapLibreGl.removeProtocol("pmtiles")
    }
  }
}

type UseMapInstanceOptions = Partial<MapOptions> & {
  showTileBoundaries?: boolean
  showCollisionBoxes?: boolean
  showOverdrawInspector?: boolean
}

const EMPTY_OPTIONS: UseMapInstanceOptions = {}

// MapLibre 6 serializes the growing style for each layer added by a diff.
// Avoid that cost on bulk replacements, even when two styles reuse layer IDs.
const BULK_LAYER_COUNT = 32

type Layer = StyleSpecification["layers"][number]
type LayerIdentity = { type: string; source?: string; "source-layer"?: string }

function canReuseLayer(before: LayerIdentity | undefined, next: LayerIdentity) {
  return (
    before?.type === next.type &&
    before.source === next.source &&
    before["source-layer"] === next["source-layer"]
  )
}

function replacedSourceIds(previous: StyleSpecification, next: StyleSpecification) {
  // Source replacements also recreate their dependent layers. MapLibre can
  // update GeoJSON data in place when the source options are unchanged.
  const replacedSources = new Set<string>()
  if (previous.sources === next.sources) return replacedSources
  for (const [id, source] of Object.entries(next.sources)) {
    const before = previous.sources[id]
    if (before === source) continue
    const reusable = before?.type === "geojson" && source.type === "geojson"
      ? isEqual({ ...before, data: undefined }, { ...source, data: undefined })
      : isEqual(before, source)
    if (!reusable) replacedSources.add(id)
  }
  return replacedSources
}

// A null result asks MapLibre to reload the full style.
function styleForDiff(previous: StyleSpecification, next: StyleSpecification) {
  if (!previous.layers.length && next.layers.length) return null
  const large = next.layers.length >= BULK_LAYER_COUNT
  if (next.layers.length - previous.layers.length >= BULK_LAYER_COUNT) return null
  if (large && "id" in previous && "id" in next && previous.id !== next.id) return null

  const replaced = large ? replacedSourceIds(previous, next) : undefined
  let byId: Map<string, Layer> | undefined
  let layers: StyleSpecification["layers"] | undefined
  let additions = 0
  for (const [index, layer] of next.layers.entries()) {
    let before: Layer | undefined = previous.layers[index]
    if (before?.id !== layer.id) {
      byId ??= new Map(previous.layers.map(item => [item.id, item]))
      before = byId.get(layer.id)
    }
    if (replaced && (!canReuseLayer(before, layer) || ("source" in layer && replaced.has(layer.source)))) {
      if (++additions >= BULK_LAYER_COUNT) return null
    }
    if (!before || before === layer) continue
    // MapLibre retains omitted zoom bounds. Reset only the rendered copy.
    const resetMin = before.minzoom !== undefined && layer.minzoom === undefined
    const resetMax = before.maxzoom !== undefined && layer.maxzoom === undefined
    if (!resetMin && !resetMax) continue
    layers ??= next.layers.slice()
    layers[index] = {
      ...layer,
      ...(resetMin && { minzoom: 0 }),
      ...(resetMax && { maxzoom: 24 }),
    }
  }
  return layers ? { ...next, layers } : next
}

type UseMapInstanceProps = {
  rendering?: WorkbenchRendering
  renderGeneration?: number
  retry?: number
  onRenderFailure?: (failed: boolean) => void
  onSourcesResolved?: (sources: StyleSpecification["sources"]) => void
  container: HTMLElement | null
  mapStyle: StyleSpecification
  resolveStyle?: (signal: AbortSignal) => Promise<StyleSpecification>
  options?: UseMapInstanceOptions
  onChange?: (value: { center: MapLibreGl.LngLat; zoom: number }) => void
  onDataChange?: (event: { map: MapLibreMap | null }) => void
  onMapLoaded?: (map: MapLibreMap) => void
  onMapRemoved?: (map: MapLibreMap) => void
  applyStylePatch?: (map: MapLibreMap, previous: StyleSpecification, next: StyleSpecification) => boolean
  prepareStyle?: (
    style: StyleSpecification,
    previousStyle?: StyleSpecification,
    map?: MapLibreMap,
  ) => StyleSpecification
}

export const useMapInstance = ({
  rendering,
  renderGeneration = 0,
  retry = 0,
  onRenderFailure,
  onSourcesResolved,
  container,
  mapStyle,
  options = EMPTY_OPTIONS,
  onChange,
  onDataChange,
  onMapLoaded,
  onMapRemoved,
  applyStylePatch,
  prepareStyle,
  resolveStyle,
}: UseMapInstanceProps) => {
  const resources = useContext(MapResourcesContext)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const appliedStyle = useRef<StyleSpecification | null>(null)
  const cameraStyle = useRef<StyleSpecification | null>(null)
  const stylePending = useRef(true)
  const mapRef = useRef<MapLibreMap | null>(null)
  const requests = useRef<{ controller: AbortController; revision: number } | null>(null)
  const reportFailure = useEffectEvent((failed: boolean) => onRenderFailure?.(failed))
  const callbacksRef = useRef({
    onChange,
    onDataChange,
    onMapLoaded,
    onMapRemoved,
    transformRequest: options.transformRequest,
  })

  useEffect(() => {
    callbacksRef.current = {
      onChange,
      onDataChange,
      onMapLoaded,
      onMapRemoved,
      transformRequest: options.transformRequest,
    }
  }, [onChange, onDataChange, onMapLoaded, onMapRemoved, options.transformRequest])

  // Read construction options only when attaching to a new container.
  // Later updates use setStyle and debug setters without replacing the map.
  const getInitialOptions = useEffectEvent(() => ({ options, mapStyle, prepareStyle, resolveStyle, rendering }))
  useEffect(() => {
    if (!container || mapRef.current) return
    const { options, mapStyle, prepareStyle, resolveStyle, rendering } = getInitialOptions()
    const deferred = resolveStyle || rendering?.resolveStyle
    const session = { controller: new AbortController(), revision: 0 }
    requests.current = session
    let detach: void | (() => void)

    let cancelled = false
    let hasLoaded = false
    const releasePmtilesProtocol = acquirePmtilesProtocol()

    let resourceRegistered = false
    const dispose = () => {
      cancelled = true
      session.controller.abort()
      const instance = mapRef.current
      mapRef.current = null
      appliedStyle.current = null
      setMap(null)
      try {
        if (instance) {
          try {
            detach?.()
            callbacksRef.current.onMapRemoved?.(instance)
          } finally {
            instance.remove()
          }
        }
      } finally {
        try {
          if (resources && resourceRegistered) MapLibreGl.removeProtocol(resources.protocol)
        } finally {
          releasePmtilesProtocol()
        }
      }
    }

    try {
      if (resources) {
        MapLibreGl.addProtocol(resources.protocol, resources.load)
        resourceRegistered = true
      }
      const transformRequest = async (url: string, type: ResourceType = "Unknown"): Promise<RequestParameters> => {
        const { signal } = session.controller
        const revision = session.revision
        try {
          const request = await renderContext(signal, callbacksRef.current.transformRequest, rendering)
            .transformRequest(url, type)
          return resources?.transform(url, type, request) ?? request
        } catch (error) {
          if (!signal.aborted && session.revision === revision && rendering?.transformRequest) reportFailure(true)
          throw error
        }
      }

      const mapOpts: MapOptions = {
        ...options,
        container,
        transformRequest,
        style: deferred
          ? {
              version: 8,
              sources: {},
              layers: [],
              ...(mapStyle.center && { center: mapStyle.center }),
              ...(mapStyle.zoom !== undefined && { zoom: mapStyle.zoom }),
              ...(mapStyle.pitch !== undefined && { pitch: mapStyle.pitch }),
              ...(mapStyle.bearing !== undefined && { bearing: mapStyle.bearing }),
            }
          : prepareStyle?.(mapStyle) ?? mapStyle,
        hash: options.hash ?? true,
        maxZoom: 24,
        attributionControl: false,
        maplibreLogo: false,
        localIdeographFontFamily: false,
      }

      const mapInstance = new MapLibreGl.Map(mapOpts)
      stylePending.current = true
      mapRef.current = mapInstance
      appliedStyle.current = deferred ? null : mapStyle
      cameraStyle.current = mapStyle
      detach = rendering?.onMap?.(mapInstance)

      const mapViewChange = () => {
        if (cancelled) return
        const handleChange = callbacksRef.current.onChange
        if (!handleChange) return
        const center = mapInstance.getCenter()
        const zoom = mapInstance.getZoom()
        handleChange({ center, zoom })
      }

      mapInstance.on("style.load", () => {
        if (cancelled) return
        stylePending.current = false
        setMap(mapInstance)
        if (!hasLoaded) {
          hasLoaded = true
          callbacksRef.current.onMapLoaded?.(mapInstance)
        }
      })

      mapInstance.on("data", (e) => {
        if (cancelled || e.dataType !== "source" || !("tile" in e)) return
        callbacksRef.current.onDataChange?.({ map: mapInstance })
      })

      mapInstance.on("error", (e) => {
        console.log("ERROR", e)
      })

      mapInstance.on("dragend", mapViewChange)
      // MapLibre emits zoom as the camera animates, before the gesture ends.
      mapInstance.on("zoom", mapViewChange)
      mapInstance.on("zoomend", mapViewChange)

      mapViewChange()
      return dispose
    } catch (error) {
      dispose()
      throw error
    }
  }, [container, resources])

  useEffect(() => {
    const mapInstance = mapRef.current
    if (!mapInstance) return

    if (options.showTileBoundaries !== undefined)
      mapInstance.showTileBoundaries = options.showTileBoundaries
    if (options.showCollisionBoxes !== undefined)
      mapInstance.showCollisionBoxes = options.showCollisionBoxes
    if (options.showOverdrawInspector !== undefined)
      mapInstance.showOverdrawInspector = options.showOverdrawInspector
  }, [container, resources, options.showTileBoundaries, options.showCollisionBoxes, options.showOverdrawInspector])

  const previousScope = useRef({ renderGeneration, retry })
  useEffect(() => {
    const mapInstance = mapRef.current
    const session = requests.current
    if (!mapInstance || !session) return

    // Tile requests continue across paint edits. Only report failures for the current revision.
    session.revision++
    const refresh = previousScope.current.renderGeneration !== renderGeneration || previousScope.current.retry !== retry
    previousScope.current = { renderGeneration, retry }
    if (refresh) {
      session.controller.abort()
      session.controller = new AbortController()
      // The same URL can now serve a different source, glyph or sprite.
      appliedStyle.current = null
      mapInstance.setStyle({ version: 8, sources: {}, layers: [] }, { diff: false, validate: false })
      stylePending.current = true
    }
    reportFailure(false)
    const applyStyle = (next: StyleSpecification) => {
      const previous = appliedStyle.current
      if (previous === next) return
      const ready = stylePending.current ? null : previous
      if ((ready && applyStylePatch?.(mapInstance, ready, next)) || isEqual(previous, next)) {
        // A committed slider value can equal its last preview by value only.
        appliedStyle.current = next
        return
      }
      // A full load finishes asynchronously. Replace an unfinished style instead
      // of trying to diff against layers MapLibre hasn't installed yet.
      const incremental = ready && styleForDiff(ready, next)
      const diff = incremental !== null
      const rendered = incremental ?? next
      const prepared = prepareStyle?.(rendered, previous ?? undefined, mapInstance) ?? rendered
      stylePending.current = !diff
      mapInstance.setStyle(prepared, { diff, validate: false })
      const camera = cameraStyle.current
      if (
        next.center &&
        (!camera ||
          !isEqual(camera.center, next.center) ||
          camera.zoom !== next.zoom ||
          camera.bearing !== next.bearing ||
          camera.pitch !== next.pitch)
      ) {
        mapInstance.jumpTo({
          center: next.center,
          zoom: next.zoom ?? 0,
          bearing: next.bearing ?? 0,
          pitch: next.pitch ?? 0,
        })
      }
      cameraStyle.current = next
      appliedStyle.current = next
    }
    if (!resolveStyle && !rendering?.resolveStyle) return applyStyle(mapStyle)
    const controller = new AbortController()
    const { signal } = controller
    const load = async () => {
      try {
        if (resolveStyle) {
          const next = await resolveStyle(signal)
          if (!signal.aborted) applyStyle(next)
        } else if (rendering?.resolveStyle) {
          const context = renderContext(signal, options.transformRequest, rendering)
          const next = await rendering.resolveStyle(cloneDeep(mapStyle), context)
          if (signal.aborted) return
          // Restore structural sharing for single-property paint edits after cloning.
          const layers = next.layers.map((layer, index) => {
            const before = appliedStyle.current?.layers[index]
            return before && isEqual(before, layer) ? before : layer
          })
          applyStyle({ ...next, layers })
          onSourcesResolved?.(next.sources)
        }
      } catch (error) {
        if (!signal.aborted) {
          if (rendering?.resolveStyle) reportFailure(true)
          else mapInstance.fire("error", { error })
        }
      }
    }
    void load()
    return () => controller.abort()
  }, [mapStyle, container, resources, applyStylePatch, prepareStyle, resolveStyle, rendering, renderGeneration, retry, options.transformRequest, onSourcesResolved])

  return map
}
