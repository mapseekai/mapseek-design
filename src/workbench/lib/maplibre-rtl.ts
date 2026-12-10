import "./maplibre-worker"
import * as MapLibreGl from "maplibre-gl"

// The MapLibre singleton survives Vite module replacement.
if (MapLibreGl.getRTLTextPluginStatus() === "unavailable") {
  void MapLibreGl.setRTLTextPlugin(
    "https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.2.3/mapbox-gl-rtl-text.min.js",
    true,
  )
}
