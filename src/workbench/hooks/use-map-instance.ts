import isEqual from "lodash.isequal"
import "../lib/maplibre-worker"
import { useEffect, useRef, useState } from "react"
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

type UseMapInstanceProps = {
  container: HTMLDivElement | null
  mapStyle: StyleSpecification
  options?: Partial<MapOptions> & {
    showTileBoundaries?: boolean
    showCollisionBoxes?: boolean
    showOverdrawInspector?: boolean
  }
  onChange?: (value: { center: MapLibreGl.LngLat; zoom: number }) => void
  onDataChange?: (event: { map: MapLibreMap | null }) => void
  onMapLoaded?: (map: MapLibreMap) => void
}

export const useMapInstance = ({
  container,
  mapStyle,
  options = {},
  onChange,
  onDataChange,
  onMapLoaded,
}: UseMapInstanceProps) => {
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const appliedStyle = useRef<StyleSpecification | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const customTransform = useRef(options.transformRequest)
  customTransform.current = options.transformRequest
  const transformRequest = async (url: string, type?: ResourceType): Promise<RequestParameters> =>
    (await customTransform.current?.(url, type)) ?? { url }

  useEffect(() => {
    if (!container || mapRef.current) return

    const releasePmtilesProtocol = acquirePmtilesProtocol()

    const mapOpts: MapOptions = {
      ...options,
      container,
      transformRequest,
      style: mapStyle,
      hash: true,
      maxZoom: 24,
      attributionControl: false,
      maplibreLogo: false,
      localIdeographFontFamily: false,
    }

    const mapInstance = new MapLibreGl.Map(mapOpts)
    mapRef.current = mapInstance

    // Apply specific options that might not be in MapOptions interface directly or need explicit setting
    if (options.showTileBoundaries !== undefined)
      mapInstance.showTileBoundaries = options.showTileBoundaries
    if (options.showCollisionBoxes !== undefined)
      mapInstance.showCollisionBoxes = options.showCollisionBoxes
    if (options.showOverdrawInspector !== undefined)
      mapInstance.showOverdrawInspector = options.showOverdrawInspector

    const mapViewChange = () => {
      if (!onChange) return
      const center = mapInstance.getCenter()
      const zoom = mapInstance.getZoom()
      onChange({ center, zoom })
    }

    mapInstance.on("style.load", () => {
      setMap(mapInstance)
      if (onMapLoaded) onMapLoaded(mapInstance)
      // Force update on language change if needed, but in functional component we might rely on props or i18n hook
    })

    mapInstance.on("data", (e) => {
      if (e.dataType !== "source" || !("tile" in e)) return
      if (onDataChange) onDataChange({ map: mapInstance })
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
      mapInstance.remove()
      releasePmtilesProtocol()
      mapRef.current = null
      appliedStyle.current = null
      setMap(null)
    }
  }, [container]) // Re-create map if container changes, but usually container ref is stable.
  // Dependency on mapStyle is tricky: we usually setStyle, not recreate map.
  // We handle setStyle in a separate effect.

  // Handle Style Updates
  useEffect(() => {
    const mapInstance = mapRef.current
    if (!mapInstance) return

    const previous = appliedStyle.current
    if (previous === mapStyle || isEqual(previous, mapStyle)) return
    mapInstance.setStyle(mapStyle, { diff: true, validate: false })
    if (
      mapStyle.center &&
      (!previous ||
        !isEqual(previous.center, mapStyle.center) ||
        previous.zoom !== mapStyle.zoom ||
        previous.bearing !== mapStyle.bearing ||
        previous.pitch !== mapStyle.pitch)
    ) {
      mapInstance.jumpTo({
        center: mapStyle.center,
        zoom: mapStyle.zoom ?? 0,
        bearing: mapStyle.bearing ?? 0,
        pitch: mapStyle.pitch ?? 0,
      })
    }
    appliedStyle.current = mapStyle
  }, [mapStyle, container])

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
