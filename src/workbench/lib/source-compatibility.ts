import type { LayerSpecification, SourceSpecification } from "maplibre-gl"
export function acceptsSource(
  layer: LayerSpecification["type"],
  source?: SourceSpecification,
): boolean {
  if (!source || layer === "background") return false
  if (layer === "raster") return ["raster", "image", "video"].includes(source.type)
  if (layer === "hillshade" || layer === "color-relief") return source.type === "raster-dem"
  return source.type === "vector" || source.type === "geojson"
}
export function needsSourceLayer(source?: SourceSpecification) {
  return source?.type === "vector"
}

/** Unknown geometry stays within the current renderer's known geometry family. */
export function compatibleLayerTypes(
  layer: LayerSpecification,
  source?: SourceSpecification,
  observedTypes: string[] = [],
): LayerSpecification["type"][] {
  if (layer.type === "background") return ["background"]
  if (!source) return [layer.type]
  if (["raster", "image", "video"].includes(source.type)) return ["raster"]
  if (source.type === "raster-dem") return ["hillshade", "color-relief"]
  const geometries = new Set<string>(observedTypes)
  function collect(data: any) {
    if (!data || typeof data !== "object") return
    if (data.type === "FeatureCollection") data.features?.forEach(collect)
    else if (data.type === "Feature") collect(data.geometry)
    else if (data.type === "GeometryCollection") data.geometries?.forEach(collect)
    else if (typeof data.type === "string") geometries.add(data.type.replace(/^Multi/, ""))
  }
  if (source.type === "geojson") collect(source.data)
  if (!geometries.size) {
    if (["fill", "fill-extrusion"].includes(layer.type)) geometries.add("Polygon")
    else if (layer.type === "line") geometries.add("LineString")
    else if (["circle", "heatmap"].includes(layer.type)) geometries.add("Point")
  }
  const types: LayerSpecification["type"][] = []
  if (geometries.has("Polygon")) types.push("fill", "fill-extrusion")
  if (geometries.has("Polygon") || geometries.has("LineString")) types.push("line")
  if (geometries.has("Point")) types.push("circle", "heatmap")
  types.push("symbol")
  return [...new Set([layer.type, ...types])].filter((type) => acceptsSource(type, source))
}
