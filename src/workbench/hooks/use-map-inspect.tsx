import { useEffect, useRef } from "react"
import { createRoot } from "react-dom/client"
import { Popup, type Map, type MapMouseEvent, type StyleSpecification } from "maplibre-gl"
import type MaplibreInspect from "@maplibre/maplibre-gl-inspect"
import MapMaplibreGlLayerPopup from "../components/MapMaplibreGlLayerPopup"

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
  const propsRef = useRef({ mapStyle, onLayerSelect })
  useEffect(() => {
    propsRef.current = { mapStyle, onLayerSelect }
  }, [mapStyle, onLayerSelect])

  useEffect(() => {
    if (!map || suspended) return

    const node = document.createElement("div")
    const root = createRoot(node)
    const popup = new Popup({
      closeOnClick: false,
      maxWidth: "min(24rem, calc(100% - 32px))",
    })
    let inspect: MaplibreInspect | undefined
    let disposed = false

    function selectLayer(id: string) {
      const { mapStyle, onLayerSelect } = propsRef.current
      const index = mapStyle.layers.findIndex((layer) => layer.id === id)
      if (index >= 0) onLayerSelect(index)
    }

    // Match the inspector's five-pixel hit area without loading it for ordinary clicks.
    const showLayers = ({ point: { x, y }, lngLat }: MapMouseEvent) => {
      const features = map.queryRenderedFeatures([[x - 5, y + 5], [x + 5, y - 5]])
      if (!features.length) {
        popup.remove()
        return
      }
      root.render(
        <MapMaplibreGlLayerPopup features={features} onLayerSelect={selectLayer} zoom={map.getZoom()} />,
      )
      popup.setLngLat(lngLat).setDOMContent(node).addTo(map)
    }

    if (inspectModeEnabled) {
      void Promise.all([
        import("@maplibre/maplibre-gl-inspect"),
        import("../components/MapMaplibreGlFeaturePropertyPopup"),
      ]).then(([{ default: Inspect }, { default: FeaturePopup }]) => {
        if (disposed) return
        inspect = new Inspect({
          popup,
          useInspectStyle: false,
          showInspectMap: true,
          showInspectButton: false,
          blockHoverPopupOnClick: true,
          renderPopup: (features) => {
            root.render(<FeaturePopup features={features} />)
            return node
          },
        })
        map.addControl(inspect)
      }).catch((error) => {
        if (!disposed) console.warn("Failed to load map inspector", error)
      })
    } else {
      map.on("click", showLayers)
    }

    return () => {
      disposed = true
      map.off("click", showLayers)
      popup.remove()
      if (inspect && map.hasControl(inspect)) {
        map.removeControl(inspect)
        map.getCanvas().style.cursor = ""
      }
      queueMicrotask(() => root.unmount())
    }
  }, [map, suspended, inspectModeEnabled])
}
