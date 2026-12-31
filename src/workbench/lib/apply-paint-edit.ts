import isEqual from "lodash.isequal"
import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl"
import { labelDeduplication } from "./label-deduplication"
import { applyLayerBatch } from "./apply-layer-batch"

/** Applies supported layer edits without making MapLibre serialize and diff the entire style. */
export function applyPaintEdit(
  map: MapLibreMap,
  previous: StyleSpecification,
  next: StyleSpecification,
): boolean {
  if (previous.layers.length !== next.layers.length || previous.layers === next.layers) return false

  // Keep the single-slider path cheap. Plan multi-layer changes only for
  // large styles where serializing the whole map dominates small edits.
  let changed = -1
  for (let i = 0; i < next.layers.length; i++) {
    if (previous.layers[i] === next.layers[i]) continue
    if (changed !== -1) return next.layers.length >= 32 && applyLayerBatch(map, previous, next)
    changed = i
  }
  if (changed === -1) return false
  const before = previous.layers[changed]
  const after = next.layers[changed]
  if (!after.paint || before.paint === after.paint || labelDeduplication(after)) return false
  if (!isEqual({ ...previous, layers: undefined }, { ...next, layers: undefined })) return false
  if (!isEqual({ ...before, paint: undefined }, { ...after, paint: undefined })) return false

  // Fall back for removals and compound edits, including color changes that
  // also clear a background pattern. Check everything before mutating the map.
  type PaintKey = Parameters<MapLibreMap["setPaintProperty"]>[1]
  const oldPaint: Record<string, unknown> = before.paint ?? {}
  const paint: Record<string, unknown> = after.paint
  let property: PaintKey | undefined
  for (const key of Object.keys({ ...oldPaint, ...paint }) as PaintKey[]) {
    if (oldPaint[key] === paint[key]) continue
    if (property !== undefined || !Object.hasOwn(paint, key)) return false
    property = key
  }
  if (property === undefined || !map.getLayer(after.id)) return false
  const value = paint[property]
  if (typeof value !== "number" && typeof value !== "string") return false
  map.setPaintProperty(after.id, property, value)
  return true
}
