import { useEffect, useRef } from "react"

import { createRoot, type Root } from "react-dom/client"
import * as MapLibreGl from "maplibre-gl"
import { type Map, type StyleSpecification } from "maplibre-gl"
import MaplibreInspect from "@maplibre/maplibre-gl-inspect"
import MapMaplibreGlLayerPopup from "../components/MapMaplibreGlLayerPopup"
import MapMaplibreGlFeaturePropertyPopup, {
  type InspectFeature,
} from "../components/MapMaplibreGlFeaturePropertyPopup"

type UseMapInspectProps = {
  map: Map | null
  mapStyle: StyleSpecification
  inspectModeEnabled: boolean
  suspended?: boolean
  onLayerSelect: (index: number) => void
}

export const useMapInspect = ({
  map,
  mapStyle,
  inspectModeEnabled,
  suspended = false,
  onLayerSelect,
}: UseMapInspectProps) => {
  const inspectRef = useRef<MaplibreInspect | null>(null)
  const popupRootRef = useRef<Root | null>(null)

  // Refs for current props to avoid stale closures in MaplibreInspect callbacks
  const propsRef = useRef({
    inspectModeEnabled,
    mapStyle,
    onLayerSelect,
  })

  useEffect(() => {
    propsRef.current = {
      inspectModeEnabled,
      mapStyle,
      onLayerSelect,
    }
  }, [inspectModeEnabled, mapStyle, onLayerSelect])

  useEffect(() => {
    if (!map || suspended) return

    const tmpNode = document.createElement("div")
    popupRootRef.current = createRoot(tmpNode)
    const popupRoot = popupRootRef.current

    const inspectPopup = new MapLibreGl.Popup({
      closeOnClick: false,
    })

    const inspect = new MaplibreInspect({
      popup: inspectPopup,
      useInspectStyle: false,
      showMapPopup: true,
      showMapPopupOnHover: false,
      showInspectMapPopupOnHover: true,
      showInspectButton: false,
      blockHoverPopupOnClick: true,
      renderPopup: (features: InspectFeature[]) => {
        const { inspectModeEnabled, onLayerSelect } = propsRef.current

        if (inspectModeEnabled) {
          inspectPopup.once("open", () => {
            popupRootRef.current?.render(<MapMaplibreGlFeaturePropertyPopup features={features} />)
          })
          return tmpNode
        } else {
          inspectPopup.once("open", () => {
            const onLayerSelectById = (id: string) => {
              const globalStyle = propsRef.current.mapStyle
              const index = globalStyle.layers.findIndex((layer) => layer.id === id)
              if (index < 0) return
              onLayerSelect(index)
            }
            // We need current zoom. Map instance has it.
            const zoom = map.getZoom()
            popupRootRef.current?.render(
              <MapMaplibreGlLayerPopup
                features={features}
                onLayerSelect={onLayerSelectById}
                zoom={zoom}
              />,
            )
          })
          return tmpNode
        }
      },
    })

    map.addControl(inspect)
    inspectRef.current = inspect

    return () => {
      inspectRef.current = null
      inspectPopup.remove()
      // Cleanup if necessary
      try {
        if (map.hasControl(inspect)) map.removeControl(inspect)
      } catch (err) {
        console.warn("Failed to remove inspect control", err)
      }
      // Dispose this exact root after the parent's React commit finishes.
      queueMicrotask(() => popupRoot.unmount())
    }
  }, [map, suspended])

  useEffect(() => {
    const inspect = inspectRef.current
    if (!inspect || !map) return

    if (inspect._showInspectMap !== inspectModeEnabled) {
      inspect.options.popup.remove()
      inspect.toggleInspector()
    }
  }, [inspectModeEnabled, map, suspended])

  return inspectRef.current
}
