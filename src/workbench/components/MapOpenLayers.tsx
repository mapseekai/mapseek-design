import type * as ReactTypes from "react"
import React from "react"
import throttle from "lodash.throttle"
import isEqual from "lodash.isequal"
import { type WithTranslation, withTranslation } from "react-i18next"

import { Button } from "../ui/components/button"
import MapMaplibreGlLayerPopup from "./MapMaplibreGlLayerPopup"
import type { InspectFeature } from "./MapMaplibreGlFeaturePropertyPopup"

import "ol/ol.css"
import { apply } from "ol-mapbox-style"
import { Map, View, Overlay } from "ol"
import LayerGroup from "ol/layer/Group"
import { unByKey } from "ol/Observable"
import type { EventsKey } from "ol/events"

import { fromLonLat, toLonLat } from "ol/proj"
import type { StyleSpecification } from "maplibre-gl"

function renderCoords(coords: string[]) {
  if (!coords || coords.length < 2) {
    return null
  } else {
    return <span>{coords.map((coord) => String(coord).padStart(7, "\u00A0")).join(", ")}</span>
  }
}

const MAPLIBRE_ZOOM_ZERO_RESOLUTION = 78271.51696402048
const RADIANS_PER_DEGREE = Math.PI / 180

export type OpenLayersCamera = {
  getCamera(): { center: [number, number]; zoom: number; bearing: number } | undefined
}

type MapOpenLayersInternalProps = {
  onMapLoaded?(map: OpenLayersCamera): void
  onMapRemoved?(map: OpenLayersCamera): void
  mapStyle: StyleSpecification
  onLayerSelect(layerId: string): void
  debugToolbox: boolean
  replaceAccessTokens(style: StyleSpecification): StyleSpecification
  onChange(view: { zoom: number; center: { lng: number; lat: number } }): unknown
} & WithTranslation

type MapOpenLayersState = {
  zoom: string
  rotation: string
  cursor: string[]
  center: string[]
  selectedFeatures?: InspectFeature[]
  styleError: string | null
}

class MapOpenLayersInternal extends React.Component<
  MapOpenLayersInternalProps,
  MapOpenLayersState
> {
  static defaultProps = {
    onLayerSelect: () => {},
  }
  private updateStyle = throttle(this.applyStyle.bind(this), 200)
  private styleRequest = 0
  private camera: OpenLayersCamera | null = null
  map: Map | null = null
  container: HTMLElement | null = null
  overlay: Overlay | undefined
  popupContainer: HTMLElement | null = null
  private eventKeys: EventsKey[] = []

  constructor(props: MapOpenLayersInternalProps) {
    super(props)
    this.state = {
      zoom: "0",
      rotation: "0",
      cursor: [] as string[],
      center: [],
      styleError: null,
    }
  }

  private async applyStyle(style: StyleSpecification, request: number) {
    const map = this.map
    if (!map) return

    try {
      const convertedStyle = this.props.replaceAccessTokens(style)
      const layers = new LayerGroup()
      if (convertedStyle.layers.length) await apply(layers, convertedStyle)
      if (this.map === map && this.styleRequest === request) map.setLayerGroup(layers)
    } catch (error) {
      if (this.map !== map || this.styleRequest !== request) return
      this.setState({ styleError: error instanceof Error ? error.message : String(error) })
    }
  }

  private requestStyle = () => {
    if (this.state.styleError !== null) this.setState({ styleError: null })
    this.updateStyle(this.props.mapStyle, ++this.styleRequest)
  }

  componentDidUpdate(prevProps: MapOpenLayersInternalProps) {
    const { mapStyle } = this.props
    if (!this.map || mapStyle === prevProps.mapStyle) return

    const view = this.map.getView()
    const previous = prevProps.mapStyle
    if (!isEqual(mapStyle.center, previous.center))
      view.setCenter(fromLonLat(mapStyle.center ?? [0, 0], view.getProjection()))
    if (mapStyle.zoom !== previous.zoom) view.setZoom(mapStyle.zoom ?? 0)
    if (mapStyle.bearing !== previous.bearing)
      view.setRotation(-(mapStyle.bearing ?? 0) * RADIANS_PER_DEGREE)

    this.requestStyle()
  }

  componentDidMount() {
    if (!this.popupContainer || !this.container) return

    this.overlay = new Overlay({
      element: this.popupContainer,
      autoPan: {
        animation: {
          duration: 250,
        },
      },
    })

    const map = new Map({
      target: this.container,
      overlays: [this.overlay],
      view: new View({
        center: fromLonLat(this.props.mapStyle.center ?? [0, 0]),
        zoom: this.props.mapStyle.zoom ?? 0,
        rotation: -(this.props.mapStyle.bearing ?? 0) * RADIANS_PER_DEGREE,
        maxResolution: MAPLIBRE_ZOOM_ZERO_RESOLUTION,
        maxZoom: 24,
        constrainRotation: false,
      }),
    })
    this.map = map
    this.camera = {
      getCamera() {
        const view = map.getView()
        const rawCenter = view.getCenter()
        const zoom = view.getZoom()
        if (!rawCenter || zoom === undefined) return
        const [lng, lat] = toLonLat(rawCenter, view.getProjection())
        const rotation = view.getRotation()
        return { center: [lng, lat], zoom, bearing: rotation ? -rotation / RADIANS_PER_DEGREE : 0 }
      },
    }
    this.props.onMapLoaded?.(this.camera)

    const pointerMoveKey = map.on("pointermove", (evt) => {
      if (!this.props.debugToolbox) return
      const coords = toLonLat(evt.coordinate)
      this.setState({
        cursor: [coords[0].toFixed(2), coords[1].toFixed(2)],
      })
    })

    const onMoveEnd = () => {
      const camera = this.camera?.getCamera()
      if (camera) {
        const [lng, lat] = camera.center
        this.props.onChange({ zoom: camera.zoom, center: { lng, lat } })
      }
    }

    onMoveEnd()
    const moveEndKey = map.on("moveend", onMoveEnd)

    const postRenderKey = map.on("postrender", () => {
      if (!this.props.debugToolbox) return
      const rawCenter = map.getView().getCenter()
      const rawZoom = map.getView().getZoom()
      if (!rawCenter || rawZoom === undefined) return
      const center = toLonLat(rawCenter)
      this.setState({
        center: [center[0].toFixed(2), center[1].toFixed(2)],
        rotation: map.getView().getRotation().toFixed(2),
        zoom: rawZoom.toFixed(2),
      })
    })

    this.eventKeys = [pointerMoveKey, moveEndKey, postRenderKey]
    this.requestStyle()
  }

  componentWillUnmount() {
    this.updateStyle.cancel()
    if (this.camera) {
      this.props.onMapRemoved?.(this.camera)
      this.camera = null
    }
    if (this.eventKeys.length > 0) {
      unByKey(this.eventKeys)
      this.eventKeys = []
    }
    if (this.map) {
      this.map.setTarget(undefined)
      this.map.dispose()
      this.map = null
    }
    this.overlay = undefined
  }

  closeOverlay = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur()
    this.overlay?.setPosition(undefined)
  }

  render() {
    const t = this.props.t
    return (
      <div className="relative size-full">
        <div
          ref={(x) => {
            this.popupContainer = x
          }}
          className="relative w-max w-map-popup-bounds border border-border bg-popover text-popover-foreground shadow-map-float"
        >
          <Button
            type="button"
            variant="subtle-primary"
            size="icon-xs"
            className="absolute top-1.5 right-1.5"
            onClick={this.closeOverlay}
            aria-label={t("Close popup")}
          >
            ×
          </Button>
          <MapMaplibreGlLayerPopup
            features={this.state.selectedFeatures || []}
            onLayerSelect={this.props.onLayerSelect}
          />
        </div>
        {this.state.styleError !== null && (
          <div className="absolute top-3 right-3 z-10 max-w-sm border border-border bg-popover p-3 text-body-sm">
            <p role="alert">
              {t("OpenLayers could not apply the style. {{message}}", { message: this.state.styleError })}
            </p>
            <Button size="sm" variant="outline" onClick={this.requestStyle}>
              {t("Retry")}
            </Button>
          </div>
        )}
        {this.props.debugToolbox && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-col gap-1 border border-border bg-card/90 px-2.5 py-2 text-body-sm text-foreground shadow-sm">
            <div>{this.state.zoom}</div>
            <div>
              <label>{t("cursor:")} </label>
              <span>{renderCoords(this.state.cursor)}</span>
            </div>
            <div>
              <label>{t("center:")} </label>
              <span>{renderCoords(this.state.center)}</span>
            </div>
            <div>
              <label>{t("rotation:")} </label>
              <span>{this.state.rotation}</span>
            </div>
          </div>
        )}
        <section
          ref={(x) => {
            this.container = x
          }}
          className="size-full"
          aria-label={t("Map view")}
        ></section>
      </div>
    )
  }
}

const MapOpenLayers: ReactTypes.ComponentType<Omit<ReactTypes.ComponentProps<typeof MapOpenLayersInternal>, keyof WithTranslation>> = withTranslation()(MapOpenLayersInternal)
export default MapOpenLayers
