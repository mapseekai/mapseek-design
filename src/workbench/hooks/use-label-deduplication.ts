import { useEffect } from "react"
import type { Map as MapLibreMap, GeoJSONSource, StyleSpecification } from "maplibre-gl"
import type { FeatureCollection } from "geojson"
import isEqual from "lodash.isequal"
import { deduplicateLabels, labelDeduplication, labelSourceId } from "../lib/label-deduplication"

export function useLabelDeduplication(map: MapLibreMap | null, style: StyleSpecification) {
  useEffect(() => {
    if (!map) return
    const layers = style.layers.filter(
      (layer) => layer.type === "symbol" && labelDeduplication(layer),
    )
    if (!layers.length) return
    const previous = new Map<string, FeatureCollection>()
    const update = () => {
      for (const layer of layers) {
        if (!("source" in layer) || typeof layer.source !== "string") continue
        const source = map.getSource(labelSourceId(layer.id)) as GeoJSONSource | undefined
        if (!source || !map.getSource(layer.source) || !map.isSourceLoaded(layer.source)) continue
        const options = {
          sourceLayer: "source-layer" in layer ? layer["source-layer"] : undefined,
          filter: layer.filter,
        }
        const features = map.querySourceFeatures(layer.source, options)
        const next = deduplicateLabels(
          features,
          labelDeduplication(layer)?.field,
          previous.get(layer.id),
        )
        if (!isEqual(previous.get(layer.id), next)) {
          previous.set(layer.id, next)
          source.setData(next)
        }
      }
    }
    map.on("idle", update)
    return () => {
      map.off("idle", update)
    }
  }, [map, style])
}
