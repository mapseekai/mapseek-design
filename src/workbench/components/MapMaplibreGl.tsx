import type * as ReactTypes from "react"
import React from "react"
import { labelRenderStyle } from "../lib/label-deduplication"
import { applyPaintEdit } from "../lib/apply-paint-edit"
import { useLabelDeduplication } from "../hooks/use-label-deduplication"
import {
  MercatorCoordinate,
  ScaleControl,
  type Map,
  type MapOptions,
  type MapMouseEvent,
  type StyleSpecification,
  type LngLat,
} from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import "../styles/maplibregl.css"
import "../lib/maplibre-rtl"
import { withTranslation, type WithTranslation } from "react-i18next"
import { MapControls } from "../ui/blocks/map-controls/index"
import { MapCoordinateStatus } from "../ui/blocks/map-coordinate-status/index"
import { useMapInstance } from "../hooks/use-map-instance"
import { useMapInspect } from "../hooks/use-map-inspect"
import type { WorkbenchPlaceSearch } from "../lib/place-search"
import { MapSearchControl } from "./MapSearchControl"
import type { WorkbenchRendering } from "../lib/workbench-rendering"
import { Alert } from "../ui/components/alert"
import { Button } from "../ui/components/button"

const MAPLIBRE_CRS_OPTIONS = ["EPSG:3857", "EPSG:4326"]
const WEB_MERCATOR_WORLD_METERS = 40075016.68557849

type ProjectionShortcut = "globe" | "mercator"

type MapViewState = {
  center: [number, number]
  zoom: number
}

function toMercatorCenter([lng, lat]: [number, number]): [number, number] {
  const mercator = MercatorCoordinate.fromLngLat({ lng, lat })
  return [
    (mercator.x - 0.5) * WEB_MERCATOR_WORLD_METERS,
    (0.5 - mercator.y) * WEB_MERCATOR_WORLD_METERS,
  ]
}

function projectionTypeToCrs(projectionType?: string) {
  return projectionType === "globe" ? "EPSG:4326" : "EPSG:3857"
}

type MapMaplibreGlInternalProps = {
  placeSearch?: WorkbenchPlaceSearch
  searchScope?: string
  rendering?: WorkbenchRendering
  renderGeneration?: number
  onSourcesResolved?(sources: StyleSpecification["sources"]): void
  onDataChange?(event: { map: Map | null }): unknown
  useMap?: typeof useMapInstance
  onMapLoaded?(map: Map): unknown
  onMapRemoved?(map: Map): unknown
  onLayerSelect(index: number): void
  mapStyle: StyleSpecification
  documentId?: string
  inspectModeEnabled: boolean
  designMode?: boolean
  options?: Partial<MapOptions> & {
    showTileBoundaries?: boolean
    showCollisionBoxes?: boolean
    showOverdrawInspector?: boolean
  }
  replaceAccessTokens(mapStyle: StyleSpecification): StyleSpecification
  onChange(value: { center: LngLat; zoom: number }): unknown
  projectionType?: string
  onProjectionChange?(projectionType: ProjectionShortcut): void
} & WithTranslation

type MapCoordinateOverlayProps = {
  map: Map | null
  projectionType?: string
  onProjectionChange?(projectionType: ProjectionShortcut): void
}

const MapCoordinateOverlay: React.FC<MapCoordinateOverlayProps> = ({
  map,
  projectionType,
  onProjectionChange,
}) => {
  const [mapView, setMapView] = React.useState<MapViewState | null>(null)
  const [cursorView, setCursorView] = React.useState<MapViewState | null>(null)
  const [crs, setCrs] = React.useState(() => projectionTypeToCrs(projectionType))

  const [previousProjection, setPreviousProjection] = React.useState(projectionType)
  if (previousProjection !== projectionType) {
    setPreviousProjection(projectionType)
    setCrs(projectionTypeToCrs(projectionType))
  }

  const [previousMap, setPreviousMap] = React.useState(map)
  if (previousMap !== map) {
    setPreviousMap(map)
    setCursorView(null)
    setMapView(null)
  }

  React.useEffect(() => {
    if (!map) return

    const syncView = () => {
      const center = map.getCenter()
      setMapView({ center: [center.lng, center.lat], zoom: map.getZoom() })
    }

    let cursorFrame: number | undefined
    let cursor: LngLat
    const handleMouseMove = (event: MapMouseEvent) => {
      cursor = event.lngLat
      if (cursorFrame !== undefined) return
      cursorFrame = requestAnimationFrame(() => {
        cursorFrame = undefined
        setCursorView({ center: [cursor.lng, cursor.lat], zoom: map.getZoom() })
      })
    }

    const handleMouseOut = () => {
      if (cursorFrame !== undefined) cancelAnimationFrame(cursorFrame)
      cursorFrame = undefined
      setCursorView(null)
    }

    const handleZoom = () => {
      setCursorView((current) => (current ? { ...current, zoom: map.getZoom() } : current))
      syncView()
    }

    syncView()
    map.on("mousemove", handleMouseMove)
    map.on("mouseout", handleMouseOut)
    map.on("zoom", handleZoom)
    map.on("dragend", syncView)
    map.on("zoomend", syncView)

    return () => {
      if (cursorFrame !== undefined) cancelAnimationFrame(cursorFrame)
      map.off("mousemove", handleMouseMove)
      map.off("mouseout", handleMouseOut)
      map.off("zoom", handleZoom)
      map.off("dragend", syncView)
      map.off("zoomend", syncView)
    }
  }, [map])

  const handleCrsChange = React.useCallback(
    async (nextCrs: string) => {
      const nextProjection = nextCrs === "EPSG:3857" ? "mercator" : "globe"
      setCrs(nextCrs)
      map?.setProjection({ type: nextProjection })
      onProjectionChange?.(nextProjection)
    },
    [map, onProjectionChange],
  )

  const coordinateView = cursorView ?? mapView
  const coordinateCenter = coordinateView
    ? crs === "EPSG:3857"
      ? toMercatorCenter(coordinateView.center)
      : coordinateView.center
    : null

  return (
    <MapCoordinateStatus
      className="absolute right-14 bottom-9 z-10 @sm:bottom-4"
      crs={crs}
      center={coordinateCenter}
      zoom={coordinateView?.zoom ?? null}
      allowedEpsgs={MAPLIBRE_CRS_OPTIONS}
      onCrsChange={handleCrsChange}
    />
  )
}

const DEFAULT_MAP_OPTIONS: NonNullable<MapMaplibreGlInternalProps["options"]> = {}

const MapMaplibreGlInternal: React.FC<MapMaplibreGlInternalProps> = React.memo(
  ({
    onDataChange,
    onSourcesResolved,
    onMapLoaded,
    onMapRemoved,
    onLayerSelect,
    mapStyle,
    documentId,
    placeSearch,
    searchScope,
    rendering,
    renderGeneration,
    inspectModeEnabled,
    useMap = useMapInstance,
    designMode = false,
    options = DEFAULT_MAP_OPTIONS,
    replaceAccessTokens,
    onChange,
    projectionType,
    onProjectionChange,
    t,
  }) => {
    const [container, setContainer] = React.useState<HTMLElement | null>(null)
    const initialViewRef = React.useRef<MapViewState | null>(null)
    const homeDocument = React.useRef<string | undefined>(undefined)
    React.useLayoutEffect(() => {
      if (!documentId || documentId === homeDocument.current) return
      homeDocument.current = documentId
      initialViewRef.current = { center: mapStyle.center ?? [0, 0], zoom: mapStyle.zoom ?? 0 }
    }, [documentId, mapStyle])

    const resolvedStyle = React.useMemo(
      () => replaceAccessTokens(mapStyle),
      [mapStyle, replaceAccessTokens],
    )

    const handleMapChange = React.useCallback(
      (value: { center: LngLat; zoom: number }) => {
        if (!initialViewRef.current) {
          initialViewRef.current = {
            center: [value.center.lng, value.center.lat],
            zoom: value.zoom,
          }
        }
        onChange(value)
      },
      [onChange],
    )

    const [renderFailed, setRenderFailed] = React.useState(false)
    const [retry, setRetry] = React.useState(0)
    const map = useMap({
      container,
      rendering,
      renderGeneration,
      retry,
      onRenderFailure: setRenderFailed,
      onSourcesResolved,
      mapStyle: resolvedStyle,
      applyStylePatch: applyPaintEdit,
      prepareStyle: labelRenderStyle,
      options,
      onChange: handleMapChange,
      onDataChange,
      onMapLoaded,
      onMapRemoved,
    })

    useLabelDeduplication(map, resolvedStyle)

    useMapInspect({
      map,
      mapStyle,
      inspectModeEnabled,
      suspended: designMode,
      onLayerSelect,
    })

    React.useEffect(() => {
      if (!map) return
      const scale = new ScaleControl({ maxWidth: 96, unit: "metric" })
      map.addControl(scale, "bottom-left")
      return () => {
        try {
          map.removeControl(scale)
        } catch {
          // 地图已销毁
        }
      }
    }, [map])

    const resetView = React.useCallback(() => {
      if (!map) return
      const initialView = initialViewRef.current
      if (!initialView) return
      map.flyTo({
        center: initialView.center,
        zoom: initialView.zoom,
        duration: 800,
      })
    }, [map])

    return (
      <div className="@container relative size-full">
        <section
          className="size-full"
          aria-label={t("Map view")}
          ref={setContainer}
          data-wd-key="maplibre:map"
        />
        <MapSearchControl key={searchScope} service={placeSearch} map={map} placeholder={t("Search")} />
        {renderFailed && (
          <div className="absolute inset-x-3 top-3 z-20 mx-auto max-w-sm bg-card">
            <Alert variant="destructive" layout="inline" className="items-center justify-between">
              {t("Style resources could not be loaded.")}
              <Button size="sm" onClick={() => setRetry(value => value + 1)}>{t("Retry")}</Button>
            </Alert>
          </div>
        )}
        <MapCoordinateOverlay
          map={map}
          projectionType={projectionType}
          onProjectionChange={onProjectionChange}
        />
        <MapControls
          onZoomIn={() => map?.zoomIn()}
          onZoomOut={() => map?.zoomOut()}
          onHome={resetView}
          labels={{
            zoomIn: t("Zoom in"),
            zoomOut: t("Zoom out"),
            locate: t("Locate"),
            home: t("Reset view"),
          }}
          className="absolute right-3 bottom-3 z-10"
        />
      </div>
    )
  },
)

const MapMaplibreGl: ReactTypes.ComponentType<Omit<ReactTypes.ComponentProps<typeof MapMaplibreGlInternal>, keyof WithTranslation>> = withTranslation()(MapMaplibreGlInternal)
export default MapMaplibreGl
