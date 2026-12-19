// Reused from map-design-next/apps/web/src/map-design/comments/feature-picking.ts.
import { isMapStyleEditValue, mapStyleControlFallback, type MapStyleControl, type MapStyleEditLayer } from "../../style-edit"
import type { MapCommentTarget } from "../../index"
import type { MapGeoJSONFeature, PointLike } from "maplibre-gl"

type PersistedProperty = string | number | boolean | null

export type PickedFeature = Pick<
  MapGeoJSONFeature,
  "geometry" | "id" | "properties" | "source" | "sourceLayer"
> & {
  layer: { id: string; paint?: Record<string, unknown>; layout?: Record<string, unknown> }
}

// queryRenderedFeatures supplies the evaluated paint and layout at the picked zoom.
// Keep those values separate from edits so untouched expressions survive applying a patch.
export function pickedStyleValue(
  layer: MapStyleEditLayer,
  rendered: PickedFeature["layer"],
  control: MapStyleControl,
) {
  const { section, property } = control
  const source = layer[section]?.[property] ?? mapStyleControlFallback(layer, control)
  if (isMapStyleEditValue(control, source)) return source

  const outline = layer.paint?.["fill-outline-color"]
  const key = property === "fill-outline-color" && (outline === undefined || outline === null)
    ? "fill-color"
    : property
  const value = rendered[section]?.[key]
  // MapLibre returns Color objects with an rgba() serializer.
  const resolved = control.kind === "color" && value !== null && value !== undefined ? String(value) : value
  return isMapStyleEditValue(control, resolved) ? resolved : source
}

export interface FeatureCandidate {
  key: string
  feature: PickedFeature
  label: string
}

const MAX_PROPERTIES = 64
const MAX_PROPERTY_BYTES = 16 * 1024
const MAX_STRING_BYTES = 8 * 1024
const encoder = new TextEncoder()
export const COMMENT_MARKER_PREFIX = "__map-design-comments:"

export function isCommentMarkerFeature(feature: PickedFeature): boolean {
  return feature.layer?.id.startsWith(COMMENT_MARKER_PREFIX) ?? false
}

export function queryBox(point: { x: number; y: number }, tolerance = 4): [PointLike, PointLike] {
  return [
    [point.x - tolerance, point.y - tolerance],
    [point.x + tolerance, point.y + tolerance],
  ]
}

export function deduplicateFeatureCandidates(
  features: readonly PickedFeature[],
): FeatureCandidate[] {
  const candidates: FeatureCandidate[] = []
  const seen = new Set<string>()
  const labels = new Map<string, number>()
  for (const feature of features) {
    if (
      !feature.source ||
      !feature.layer?.id ||
      feature.layer.id.startsWith("__map-design-highlight:") ||
      isCommentMarkerFeature(feature) ||
      !commentableGeometry(feature.geometry)
    )
      continue
    const key = identityKey(feature)
    if (seen.has(key)) continue
    seen.add(key)
    const label = candidateLabel(feature.layer.id)
    const count = (labels.get(label) ?? 0) + 1
    labels.set(label, count)
    candidates.push({ key, feature, label: count === 1 ? label : `${label} (${count})` })
  }
  return candidates
}

export function buildCommentTarget(
  feature: PickedFeature,
  anchor: [number, number],
): MapCommentTarget {
  const target: MapCommentTarget = {
    layerId: feature.layer.id,
    sourceId: feature.source,
    properties: persistedProperties(feature.properties),
    anchor,
    geometryType: feature.geometry.type,
  }
  if (feature.sourceLayer) target.sourceLayer = feature.sourceLayer
  if (usableFeatureId(feature.id)) target.featureId = feature.id
  return target
}

export function featureScopeAvailable(...args: Parameters<typeof featureScopeStatus>): boolean {
  return featureScopeStatus(...args) !== "unavailable"
}

export function featureScopeStatus(
  feature: Pick<PickedFeature, "id" | "source">,
  generatedSources: ReadonlySet<string>,
  style?: { sources?: Record<string, unknown> } | null,
): "unique" | "unverified" | "unavailable" {
  if (!usableFeatureId(feature.id) || generatedSources.has(feature.source)) return "unavailable"
  const source = style?.sources?.[feature.source] as
    | { type?: unknown; promoteId?: unknown; data?: unknown; cluster?: boolean }
    | undefined
  if (source?.type !== "geojson" || typeof source.data !== "object" || source.data === null)
    return "unverified"
  const data = source.data as { type?: unknown; features?: unknown; id?: unknown }
  const features: unknown[] | null =
    data.type === "FeatureCollection" && Array.isArray(data.features)
      ? data.features
      : data.type === "Feature"
        ? [data]
        : null
  if (!features) return "unavailable"
  const key = source.promoteId
  if (key !== undefined && key !== null && typeof key !== "string") return "unavailable"
  let matched = false
  for (const item of features) {
    if (typeof item !== "object" || item === null) return "unavailable"
    const record = item as { id?: unknown; properties?: Record<string, unknown> }
    let id = record.id
    if (key) {
      id = record.properties?.[key]
      // MapLibre converts promoted booleans to numeric IDs.
      if (typeof id === "boolean") id = Number(id)
    } else if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 0) {
      // Tile encoding can coerce unpromoted string IDs to 0.
      return "unavailable"
    }
    if (id !== feature.id) continue
    if (matched) return "unavailable"
    matched = true
  }
  if (!matched) return "unavailable"
  return source.cluster ? "unverified" : "unique"
}

export function generatedSourceIds(
  style: { sources?: Record<string, unknown> } | null | undefined,
): Set<string> {
  const ids = new Set<string>()
  for (const [id, source] of Object.entries(style?.sources ?? {})) {
    if (
      typeof source === "object" &&
      source !== null &&
      (source as { generateId?: unknown }).generateId === true
    )
      ids.add(id)
  }
  return ids
}

export function persistedProperties(
  input: Record<string, unknown> | null | undefined,
): Record<string, PersistedProperty> {
  const output: Record<string, PersistedProperty> = Object.create(null) as Record<
    string,
    PersistedProperty
  >
  let bytes = 2
  for (const [key, value] of Object.entries(input ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    if (!key || Object.keys(output).length >= MAX_PROPERTIES || !isPersistedProperty(value))
      continue
    if (typeof value === "number" && !Number.isFinite(value)) continue
    if (
      encoder.encode(key).length > 256 ||
      (typeof value === "string" && encoder.encode(value).length > MAX_STRING_BYTES)
    )
      continue
    const nextBytes = encoder.encode(JSON.stringify({ [key]: value })).length
    if (bytes + nextBytes > MAX_PROPERTY_BYTES) continue
    output[key] = value
    bytes += nextBytes
  }
  return output
}

function identityKey(feature: PickedFeature): string {
  const prefix = JSON.stringify([feature.layer.id, feature.source, feature.sourceLayer ?? ""])
  if (usableFeatureId(feature.id)) return `${prefix}:id:${typeof feature.id}:${String(feature.id)}`
  return `${prefix}:fallback:${stableStringify(persistedProperties(feature.properties))}:${normalizedGeometry(feature.geometry)}`
}

function usableFeatureId(id: PickedFeature["id"]): id is string | number {
  return typeof id === "string"
    ? id.length > 0 && id.length <= 256
    : typeof id === "number" && Number.isSafeInteger(id)
}

function commentableGeometry(
  geometry: PickedFeature["geometry"] | null | undefined,
): geometry is PickedFeature["geometry"] {
  return Boolean(geometry)
}

function normalizedGeometry(geometry: PickedFeature["geometry"]): string {
  return stableStringify(normalizeLongitude(geometry))
}

function normalizeLongitude(value: unknown): unknown {
  if (!Array.isArray(value)) {
    if (typeof value !== "object" || value === null) return value
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [key, normalizeLongitude(nested)]),
    )
  }
  if (value.length >= 2 && typeof value[0] === "number" && typeof value[1] === "number") {
    const longitude = ((((value[0] + 180) % 360) + 360) % 360) - 180
    return [longitude, value[1], ...value.slice(2)]
  }
  return value.map(normalizeLongitude)
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`
  if (typeof value === "object" && value !== null) {
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, nested]) => `${JSON.stringify(key)}:${stableStringify(nested)}`)
      .join(",")}}`
  }
  return JSON.stringify(value)
}

export function candidateLabel(layerId: string): string {
  // Americana appends serialized filters to layer IDs. Keep ordinary IDs intact.
  const filter = /_(?:(?:all|any)[_,])*(?:!,?|,!?|_)?(?:in,)?get,class,/.exec(layerId)
  if (!filter?.index) return layerId
  const name = layerId.slice(0, filter.index)
  const kind = layerId.slice(filter.index + filter[0].length).split(/[, _]/, 1)[0]
  return kind && kind !== "literal" ? `${name} · ${kind}` : name
}

function isPersistedProperty(value: unknown): value is PersistedProperty {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    typeof value === "number"
  )
}
