import { useEffect } from "react"
import type { Map as MapLibreMap, GeoJSONSource, StyleSpecification } from "maplibre-gl"
import isEqual from "lodash.isequal"
import { deduplicateLabels, labelDeduplication, labelSourceData, labelSourceId } from "../lib/label-deduplication"

export function useLabelDeduplication(map: MapLibreMap | null, style: StyleSpecification) {
  useEffect(() => {
    if (!map) return
    const layers = style.layers.filter(
      (layer) => layer.type === "symbol" && labelDeduplication(layer),
    )
    if (!layers.length) return
    const update = () => {
      for (const layer of layers) {
        if (!("source" in layer) || typeof layer.source !== "string") continue
        const source = map.getSource<GeoJSONSource>(labelSourceId(layer.id))
        if (source?.type !== "geojson" || !map.getSource(layer.source) || !map.isSourceLoaded(layer.source)) continue
        const options = {
          sourceLayer: "source-layer" in layer ? layer["source-layer"] : undefined,
          filter: layer.filter,
        }
        const features = map.querySourceFeatures(layer.source, options)
        const previous = labelSourceData(source)
        const next = deduplicateLabels(features, labelDeduplication(layer)?.field, previous)
        if (!isEqual(previous, next)) void source.setData(next)
      }
    }
    map.on("idle", update)
    return () => {
      map.off("idle", update)
    }
  }, [map, style])
}
