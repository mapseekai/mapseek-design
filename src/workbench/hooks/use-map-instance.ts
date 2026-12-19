import isEqual from "lodash.isequal"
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

let pmtilesProtocol: Protocol | null = null
let pmtilesProtocolUsers = 0

const acquirePmtilesProtocol = () => {
  if (pmtilesProtocolUsers === 0) {
    pmtilesProtocol = new Protocol({ metadata: true })
    MapLibreGl.addProtocol("pmtiles", pmtilesProtocol.tile)
  }

  pmtilesProtocolUsers += 1

  return () => {
    pmtilesProtocolUsers -= 1

    if (pmtilesProtocolUsers === 0) {
      MapLibreGl.removeProtocol("pmtiles")
      pmtilesProtocol = null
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

type LayerIdentity = { type: string; source?: string; "source-layer"?: string }

function canReuseLayer(before: LayerIdentity | undefined, next: LayerIdentity) {
  return (
    before?.type === next.type &&
    before.source === next.source &&
    before["source-layer"] === next["source-layer"]
  )
}

function shouldDiffStyle(previous: StyleSpecification | null, next: StyleSpecification) {
  if (!previous || (previous.layers.length === 0 && next.layers.length > 0)) return false
  if (next.layers.length < BULK_LAYER_COUNT) return true
  if (next.layers.length - previous.layers.length >= BULK_LAYER_COUNT) return false

  if ("id" in previous && "id" in next && previous.id !== next.id) return false

  // Source replacements also recreate their dependent layers. MapLibre can
  // update GeoJSON data in place when the source options are unchanged.
  const replacedSources = new Set<string>()
  if (previous.sources !== next.sources) {
    for (const [id, source] of Object.entries(next.sources)) {
      const before = previous.sources[id]
      if (before === source) continue
      const reusable = before?.type === "geojson" && source.type === "geojson"
        ? isEqual({ ...before, data: undefined }, { ...source, data: undefined })
        : isEqual(before, source)
      if (!reusable) replacedSources.add(id)
    }
  }

  // As in MapLibre's diffLayers, a new type or source recreates the layer.
  // Group visibility and paint changes can still use the incremental path.
  const existing = new Map(previous.layers.map((layer) => [layer.id, layer]))
  let additions = 0
  for (const layer of next.layers) {
    if (
      !canReuseLayer(existing.get(layer.id), layer) ||
      ("source" in layer && replacedSources.has(layer.source))
    ) {
      additions++
      if (additions >= BULK_LAYER_COUNT) return false
    }
  }
  return true
}

type UseMapInstanceProps = {
  container: HTMLElement | null
  mapStyle: StyleSpecification
  resolveStyle?: (signal: AbortSignal) => Promise<StyleSpecification>
  options?: UseMapInstanceOptions
  onChange?: (value: { center: MapLibreGl.LngLat; zoom: number }) => void
  onDataChange?: (event: { map: MapLibreMap | null }) => void
  onMapLoaded?: (map: MapLibreMap) => void
  onMapRemoved?: (map: MapLibreMap) => void
  prepareStyle?: (
    style: StyleSpecification,
    previousStyle?: StyleSpecification,
    map?: MapLibreMap,
  ) => StyleSpecification
}

export const useMapInstance = ({
  container,
  mapStyle,
  options = EMPTY_OPTIONS,
  onChange,
  onDataChange,
  onMapLoaded,
  onMapRemoved,
  prepareStyle,
  resolveStyle,
}: UseMapInstanceProps) => {
  const resources = useContext(MapResourcesContext)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const appliedStyle = useRef<StyleSpecification | null>(null)
  const stylePending = useRef(true)
  const mapRef = useRef<MapLibreMap | null>(null)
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
  const getInitialOptions = useEffectEvent(() => ({ options, mapStyle, prepareStyle, resolveStyle }))
  useEffect(() => {
    if (!container || mapRef.current) return
    const { options, mapStyle, prepareStyle, resolveStyle } = getInitialOptions()

    let cancelled = false
    let hasLoaded = false
    const releasePmtilesProtocol = acquirePmtilesProtocol()

    if (resources) MapLibreGl.addProtocol(resources.protocol, resources.load)
    const transformRequest = async (url: string, type: ResourceType = "Unknown"): Promise<RequestParameters> => {
      const request = (await callbacksRef.current.transformRequest?.(url, type)) ?? { url }
      return resources?.transform(url, type, request) ?? request
    }

    const mapOpts: MapOptions = {
      ...options,
      container,
      transformRequest,
      style: resolveStyle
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
      hash: true,
      maxZoom: 24,
      attributionControl: false,
      maplibreLogo: false,
      localIdeographFontFamily: false,
    }

    const mapInstance = new MapLibreGl.Map(mapOpts)
    stylePending.current = true
    mapRef.current = mapInstance
    appliedStyle.current = resolveStyle ? null : mapStyle

    // Apply specific options that might not be in MapOptions interface directly or need explicit setting
    if (options.showTileBoundaries !== undefined)
      mapInstance.showTileBoundaries = options.showTileBoundaries
    if (options.showCollisionBoxes !== undefined)
      mapInstance.showCollisionBoxes = options.showCollisionBoxes
    if (options.showOverdrawInspector !== undefined)
      mapInstance.showOverdrawInspector = options.showOverdrawInspector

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

    // Zoom handling with RAF is less needed in functional components if we don't store zoom in state for rendering,
    // but if we need it for UI, we might.
    // The original code used RAF for zoom state update.
    // For now, we delegate to onChange.

    mapInstance.on("dragend", mapViewChange)
    mapInstance.on("zoomend", mapViewChange)

    // Initial view change trigger
    mapViewChange()

    return () => {
      cancelled = true
      callbacksRef.current.onMapRemoved?.(mapInstance)
      mapInstance.remove()
      releasePmtilesProtocol()
      if (resources) MapLibreGl.removeProtocol(resources.protocol)
      mapRef.current = null
      appliedStyle.current = null
      setMap(null)
    }
  }, [container, resources]) // Re-create map if container changes, but usually container ref is stable.
  // Dependency on mapStyle is tricky: we usually setStyle, not recreate map.
  // We handle setStyle in a separate effect.

  // Handle Style Updates
  useEffect(() => {
    const mapInstance = mapRef.current
    if (!mapInstance) return

    const applyStyle = (next: StyleSpecification) => {
      const previous = appliedStyle.current
      if (previous === next || isEqual(previous, next)) return
      // A full load finishes asynchronously. Replace an unfinished style instead
      // of trying to diff against layers MapLibre hasn't installed yet.
      const diff = !stylePending.current && shouldDiffStyle(previous, next)
      const prepared = prepareStyle?.(next, previous ?? undefined, mapInstance) ?? next
      stylePending.current = !diff
      mapInstance.setStyle(prepared, { diff, validate: false })
      if (
        next.center &&
        (!previous ||
          !isEqual(previous.center, next.center) ||
          previous.zoom !== next.zoom ||
          previous.bearing !== next.bearing ||
          previous.pitch !== next.pitch)
      ) {
        mapInstance.jumpTo({
          center: next.center,
          zoom: next.zoom ?? 0,
          bearing: next.bearing ?? 0,
          pitch: next.pitch ?? 0,
        })
      }
      appliedStyle.current = next
    }
    if (!resolveStyle) return applyStyle(mapStyle)
    const controller = new AbortController()
    const { signal } = controller
    const load = async () => {
      try {
        const next = await resolveStyle(signal)
        if (!signal.aborted) applyStyle(next)
      } catch (error) {
        if (!signal.aborted) mapInstance.fire("error", { error })
      }
    }
    void load()
    return () => controller.abort()
  }, [mapStyle, container, resources, prepareStyle, resolveStyle])

  // Handle Option Updates
  useEffect(() => {
    const mapInstance = mapRef.current
    if (!mapInstance) return

    if (options.showTileBoundaries !== undefined)
      mapInstance.showTileBoundaries = options.showTileBoundaries
    if (options.showCollisionBoxes !== undefined)
      mapInstance.showCollisionBoxes = options.showCollisionBoxes
    if (options.showOverdrawInspector !== undefined)
      mapInstance.showOverdrawInspector = options.showOverdrawInspector
  }, [options.showTileBoundaries, options.showCollisionBoxes, options.showOverdrawInspector])

  return map
}
