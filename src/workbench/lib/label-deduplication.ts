import type { Feature, FeatureCollection, Geometry, Position } from "geojson"
import type { StyleSpecification, SymbolLayerSpecification } from "maplibre-gl"

export const LABEL_DEDUP_KEY = "mapseek:label-deduplication"
export type LabelDeduplication = { enabled: boolean; field?: string }
export function labelDeduplication(layer: { metadata?: unknown }): LabelDeduplication | undefined {
  const value = (layer.metadata as Record<string, any> | undefined)?.[LABEL_DEDUP_KEY]
  return value?.enabled === true ? value : undefined
}
export const labelSourceId = (id: string) => `__muse_labels_${id}`

// Choose an interior point on the widest interval of a horizontal scanline.
// ponytail: uses loaded polygon fragments, not the complete feature center.
export function polygonLabelPoint(
  geometry: Geometry,
): { point: Position; area: number } | undefined {
  const polygons =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : []
  let best: { point: Position; area: number } | undefined
  for (const rings of polygons) {
    const outer = rings[0]
    if (!outer?.length) continue
    let minY = Infinity,
      maxY = -Infinity,
      area = 0
    for (let i = 0; i < outer.length; i++) {
      const a = outer[i],
        b = outer[(i + 1) % outer.length]
      minY = Math.min(minY, a[1])
      maxY = Math.max(maxY, a[1])
      area += a[0] * b[1] - b[0] * a[1]
    }
    const y = (minY + maxY) / 2
    const xs: number[] = []
    for (const ring of rings)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i],
          b = ring[(i + 1) % ring.length]
        if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]))
      }
    xs.sort((a, b) => a - b)
    let width = 0,
      point: Position | undefined
    for (let i = 0; i + 1 < xs.length; i += 2)
      if (xs[i + 1] - xs[i] > width) {
        width = xs[i + 1] - xs[i]
        point = [(xs[i] + xs[i + 1]) / 2, y]
      }
    area = Math.abs(area)
    if (point && (!best || area > best.area)) best = { point, area }
  }
  return best
}

export function deduplicateLabels(
  features: Feature[],
  field?: string,
  previous: FeatureCollection = { type: "FeatureCollection", features: [] },
): FeatureCollection {
  const candidates = new Map<string, { feature: Feature; area: number }>()
  const oldPoints = new Map(
    previous.features.map((feature) => {
      const id = field ? feature.properties?.[field] : feature.id
      return [JSON.stringify([typeof id, id]), feature.geometry]
    }),
  )
  for (const feature of features) {
    const id = field ? feature.properties?.[field] : feature.id
    if (typeof id !== "string" && (typeof id !== "number" || !Number.isFinite(id))) continue
    const key = JSON.stringify([typeof id, id])
    const candidate = polygonLabelPoint(feature.geometry)
    if (!candidate || (candidates.get(key)?.area ?? -1) >= candidate.area) continue
    candidates.set(key, {
      area: candidate.area,
      feature: {
        type: "Feature",
        id: feature.id,
        properties: feature.properties,
        geometry: oldPoints.get(key) ?? { type: "Point", coordinates: candidate.point },
      },
    })
  }
  return {
    type: "FeatureCollection",
    features: [...candidates.values()].map(({ feature }) => feature),
  }
}

export function labelRenderStyle(style: StyleSpecification): StyleSpecification {
  const sources = { ...style.sources }
  const layers = style.layers.flatMap((layer) => {
    if (layer.type !== "symbol" || !labelDeduplication(layer)) return [layer]
    const id = labelSourceId(layer.id)
    sources[id] = { type: "geojson", data: { type: "FeatureCollection", features: [] } }
    // Keep the original tiles loaded even when this is their only visible layer.
    const probe = {
      ...layer,
      id: `${id}_probe`,
      paint: { ...layer.paint, "text-opacity": 0, "icon-opacity": 0 },
      layout: {
        ...layer.layout,
        "text-allow-overlap": true,
        "text-ignore-placement": true,
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    }
    const labels: SymbolLayerSpecification = {
      ...layer,
      source: id,
      layout: { ...layer.layout, "symbol-placement": "point" },
    }
    delete labels["source-layer"]
    // Filtering happens on the original features before their geometry becomes Point.
    delete labels.filter
    return [probe, labels]
  })
  return { ...style, sources, layers }
}
