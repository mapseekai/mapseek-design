import isEqual from "lodash.isequal"
import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl"
import { labelDeduplication } from "./label-deduplication"

type Layers = StyleSpecification["layers"]
type PaintKey = Parameters<MapLibreMap["setPaintProperty"]>[1]

// Keep a longest increasing subsequence of original positions. For example,
// moving the last layer to the front requires one move, not N - 1 re-adds.
function stationaryIndices(positions: number[]) {
  const tails: number[] = []
  const parent: number[] = []
  for (const [i, position] of positions.entries()) {
    let low = 0
    let high = tails.length
    while (low < high) {
      const mid = (low + high) >>> 1
      if (positions[tails[mid]] < position) low = mid + 1
      else high = mid
    }
    parent[i] = low === 0 ? -1 : tails[low - 1]
    tails[low] = i
  }
  const keep = new Set<number>()
  for (let i = tails[tails.length - 1]; i >= 0; i = parent[i]) keep.add(i)
  return keep
}

function reorder(map: MapLibreMap, before: Layers, after: Layers) {
  const byId = new Map(before.map((layer, i) => [layer.id, i]))
  const positions: number[] = []
  for (const layer of after) {
    const index = byId.get(layer.id)
    if (index === undefined || !isEqual(layer, before[index])) return false
    byId.delete(layer.id)
    positions.push(index)
  }
  const keep = stationaryIndices(positions)
  for (let i = after.length - 1; i >= 0; i--) {
    if (!keep.has(i)) map.moveLayer(after[i].id, after[i + 1]?.id)
  }
  return true
}

// Preflight the entire edit before making any calls. A runtime with extra
// layers (e.g. label probes or host overlays) stays on the regular diff path.
export function applyLayerBatch(map: MapLibreMap, previous: StyleSpecification, next: StyleSpecification) {
  const before = previous.layers
  const after = next.layers
  if (before.length !== after.length || !isEqual({ ...previous, layers: null }, { ...next, layers: null })) return false
  const order = map.getLayersOrder()
  if (order.length !== before.length || before.some((layer, i) =>
    layer.id !== order[i] || labelDeduplication(layer) || "ref" in layer)) return false
  if (before.some((layer, i) => layer.id !== after[i].id)) return reorder(map, before, after)

  const changes: (() => void)[] = []
  for (let i = 0; i < before.length; i++) {
    if (before[i] === after[i]) continue
    const { paint: oldPaint, layout: oldLayout, ...oldLayer } = before[i]
    const { paint, layout, ...layer } = after[i]
    if (!isEqual(oldLayer, layer)) return false
    const { visibility: oldVisibility, ...oldRest } = oldLayout ?? {}
    const { visibility, ...rest } = layout ?? {}
    if (!isEqual(oldRest, rest)) return false
    if (oldVisibility !== visibility) {
      if (visibility !== undefined && visibility !== "visible" && visibility !== "none") return false
      changes.push(() => map.setLayoutProperty(layer.id, "visibility", visibility))
    }
    if (oldPaint === paint) continue
    const from: Record<string, unknown> = oldPaint ?? {}
    const to: Record<string, unknown> = paint ?? {}
    for (const key of Object.keys({ ...from, ...to }) as PaintKey[]) {
      const value = to[key]
      if (isEqual(from[key], value)) continue
      if (!Object.hasOwn(to, key) || (typeof value !== "string" && typeof value !== "number")) return false
      changes.push(() => map.setPaintProperty(layer.id, key, value))
    }
  }
  for (const apply of changes) apply()
  return true
}
