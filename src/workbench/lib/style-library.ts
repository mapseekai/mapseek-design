import { Color, convertFilter } from "@maplibre/maplibre-gl-style-spec"
import type { FillLayerSpecification, LayerSpecification, LineLayerSpecification } from "maplibre-gl"
import type { StyleSpecificationWithId } from "./definitions"
import isEqual from "lodash.isequal"

export type StylePreset = {
  name: string
  strokeColor: string
  strokeWidth: number
} & (
  // Previously saved libraries have no type and remain usable on either geometry.
  | { type?: "fill"; fillColor: string }
  | { type: "line"; fillColor?: never }
)

/** Portable, independent of the map's layer IDs, sources and credentials. */
export type StyleLibrary = { name: string; presets: StylePreset[] }
export type SavedPreset = StylePreset & { id: string; library?: string }
export type StyleLibraryImportContext = { canEdit: boolean; commit(library: StyleLibrary): boolean }
export type StyleLibrarySaveContext = { library: StyleLibrary; close(): void }

const libraryKey = "mapseek:style-library"
const presetKey = "mapseek:preset"
const strokeKey = "mapseek:stroke"
const outlineKey = "mapseek:outline-for"
const outlinePrefix = "mapseek-outline:"
type Stroke = Pick<StylePreset, "strokeColor" | "strokeWidth">
type Layer = LayerSpecification

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function hasName(value: unknown): value is string {
  return typeof value === "string" && !!value.trim()
}

export function isPresetColor(value: unknown): value is string {
  return typeof value === "string" && !!Color.parse(value)
}

function validStroke(item: Record<string, unknown>): boolean {
  return isPresetColor(item.strokeColor) && typeof item.strokeWidth === "number" &&
    Number.isFinite(item.strokeWidth) && item.strokeWidth >= 0
}

export function isStylePreset(value: unknown): value is StylePreset {
  const item = record(value)
  if (!hasName(item.name) || !validStroke(item)) return false
  if (item.type === "line") return item.fillColor === undefined
  return (item.type === undefined || item.type === "fill") && isPresetColor(item.fillColor)
}

// Explicitly copy only portable fields across the host/file boundary.
export function portablePreset(preset: StylePreset): StylePreset {
  const { type, name, strokeColor, strokeWidth } = preset
  const common = { name: name.trim(), strokeColor, strokeWidth }
  if (type === "line") return { ...common, type }
  return { ...common, ...(type && { type }), fillColor: preset.fillColor }
}

export function supportsLayer(preset: StylePreset, type: Layer["type"]): boolean {
  if (type === "line") return preset.type !== "fill"
  return (type === "fill" || type === "circle") && preset.type !== "line"
}

export function parseStyleLibrary(input: unknown): StyleLibrary | null {
  const { name, presets } = record(input)
  if (!hasName(name) || !Array.isArray(presets) || !presets.length || !presets.every(isStylePreset)) return null
  const entries = presets.map(portablePreset)
  if (new Set(entries.map(p => p.name)).size !== entries.length) return null
  return { name: name.trim(), presets: entries }
}

export function readPresets(metadata: unknown): SavedPreset[] {
  const list = record(metadata)[libraryKey]
  if (!Array.isArray(list)) return []
  const used = new Set<string>()
  return list.filter((p): p is SavedPreset => {
    const { id, library } = record(p)
    if (!hasName(id) || used.has(id) || (library !== undefined && !hasName(library)) || !isStylePreset(p)) return false
    used.add(id)
    return true
  })
}

function withPresets(style: StyleSpecificationWithId, entries: SavedPreset[]) {
  const metadata = { ...record(style.metadata) }
  if (entries.length) metadata[libraryKey] = entries
  else delete metadata[libraryKey]
  return { ...style, metadata }
}

// Imported libraries are snapshots. Never overwrite a local preset on a name collision.
export function addStyleLibrary(style: StyleSpecificationWithId, input: unknown): StyleSpecificationWithId {
  const library = parseStyleLibrary(input)
  if (!library) throw new Error("Invalid style library")
  const entries = readPresets(style.metadata)
  const names = new Map(entries.map(p => [p.name, p]))
  const initial = entries.length
  for (const item of library.presets) {
    let name = item.name
    for (let n = 2; names.has(name); n++) {
      const existing = names.get(name)
      if (existing && isEqual(portablePreset(existing), { ...item, name })) break
      name = item.name + " (" + n + ")"
    }
    if (names.has(name)) continue
    const preset = { ...item, name, library: library.name, id: crypto.randomUUID() }
    names.set(name, preset)
    entries.push(preset)
  }
  return entries.length === initial ? style : withPresets(style, entries)
}

export function presetId(layer: Layer) {
  const id = record(layer.metadata)[presetKey]
  return hasName(id) ? id : undefined
}

export function fillStroke(layer: Layer): Stroke | undefined {
  const stroke = record(record(layer.metadata)[strokeKey])
  if (layer.type === "fill" && validStroke(stroke)) return stroke as Stroke
}

function setBinding(layer: Layer, id?: string, stroke?: Stroke): Layer {
  const metadata = { ...record(layer.metadata) }
  if (id) metadata[presetKey] = id
  else delete metadata[presetKey]
  if (stroke) metadata[strokeKey] = { strokeColor: stroke.strokeColor, strokeWidth: stroke.strokeWidth }
  else delete metadata[strokeKey]
  return { ...layer, metadata }
}

export function detachPreset(layer: Layer): Layer {
  return setBinding(layer, undefined, fillStroke(layer))
}

export function setFillStroke(layer: FillLayerSpecification, stroke?: Stroke): Layer {
  return setBinding(layer, undefined, stroke)
}

export function applyPreset(layer: Layer, preset: SavedPreset): Layer {
  if (!supportsLayer(preset, layer.type)) return layer
  const { fillColor, strokeColor, strokeWidth } = preset
  if (layer.type === "fill") {
    const paint = { ...layer.paint, "fill-color": fillColor }
    delete paint["fill-pattern"]
    delete paint["fill-outline-color"]
    return setBinding({ ...layer, paint }, preset.id, preset)
  }
  if (layer.type === "circle") {
    return setBinding({ ...layer, paint: {
      ...layer.paint, "circle-color": fillColor, "circle-stroke-color": strokeColor, "circle-stroke-width": strokeWidth,
    } }, preset.id)
  }
  if (layer.type === "line") {
    const paint = { ...layer.paint, "line-color": strokeColor, "line-width": strokeWidth }
    delete paint["line-pattern"]
    delete paint["line-gradient"]
    return setBinding({ ...layer, paint }, preset.id)
  }
  return layer
}

export function savePreset(style: StyleSpecificationWithId, preset: SavedPreset): StyleSpecificationWithId {
  const entries = readPresets(style.metadata)
  const index = entries.findIndex(p => p.id === preset.id)
  if (index < 0) return withPresets(style, [...entries, preset])
  entries[index] = preset
  return withPresets({
    ...style,
    layers: style.layers.map(layer => {
      if (presetId(layer) !== preset.id) return layer
      return supportsLayer(preset, layer.type) ? applyPreset(layer, preset) : detachPreset(layer)
    }),
  }, entries)
}

export function removePreset(style: StyleSpecificationWithId, id: string): StyleSpecificationWithId {
  return withPresets({
    ...style,
    layers: style.layers.map(layer => presetId(layer) === id ? detachPreset(layer) : layer),
  }, readPresets(style.metadata).filter(p => p.id !== id))
}

function matches(layer: Layer, preset: SavedPreset) {
  if (!supportsLayer(preset, layer.type)) return false
  const { fillColor, strokeColor, strokeWidth } = preset
  if (layer.type === "circle") return layer.paint?.["circle-color"] === fillColor &&
    layer.paint?.["circle-stroke-color"] === strokeColor && layer.paint["circle-stroke-width"] === strokeWidth
  if (layer.type === "line") return layer.paint?.["line-color"] === strokeColor &&
    layer.paint["line-width"] === strokeWidth && !layer.paint["line-pattern"] && !layer.paint["line-gradient"]
  const stroke = fillStroke(layer)
  return layer.type === "fill" && layer.paint?.["fill-color"] === fillColor &&
    stroke?.strokeColor === strokeColor && stroke.strokeWidth === strokeWidth
}

export function isPresetOutline(layer: Layer) {
  return layer.type === "line" && layer.id.startsWith(outlinePrefix) && hasName(record(layer.metadata)[outlineKey])
}

// MapLibre fill-outline-color has no width control. Use an adjacent native line
// in the persisted document so consumers need no Mapseek renderer or plugin.
function outline(layer: FillLayerSpecification, stroke: Stroke, id: string): LineLayerSpecification {
  const paint = layer.paint
  const layout: NonNullable<LineLayerSpecification["layout"]> = { "line-join": "round" }
  const linePaint: NonNullable<LineLayerSpecification["paint"]> = {
    "line-color": stroke.strokeColor, "line-width": stroke.strokeWidth,
  }
  const result: LineLayerSpecification = {
    id, type: "line", source: layer.source, metadata: { [outlineKey]: layer.id },
    layout, paint: linePaint,
    filter: ["==", ["geometry-type"], "Polygon"],
  }
  if (layer.filter !== undefined) {
    try {
      result.filter = ["all", ["==", ["geometry-type"], "Polygon"], convertFilter(layer.filter)]
    } catch {
      // Let normal style validation report incomplete filters while editing.
      result.filter = layer.filter
    }
  }
  if (layer["source-layer"] !== undefined) result["source-layer"] = layer["source-layer"]
  if (layer.minzoom !== undefined) result.minzoom = layer.minzoom
  if (layer.maxzoom !== undefined) result.maxzoom = layer.maxzoom
  if (layer.layout?.visibility !== undefined) layout.visibility = layer.layout.visibility
  if (layer.layout?.["fill-sort-key"] !== undefined) layout["line-sort-key"] = layer.layout["fill-sort-key"]
  if (paint?.["fill-opacity"] !== undefined) linePaint["line-opacity"] = paint["fill-opacity"]
  if (paint?.["fill-layer-opacity"] !== undefined) linePaint["line-layer-opacity"] = paint["fill-layer-opacity"]
  if (paint?.["fill-translate"]) linePaint["line-translate"] = paint["fill-translate"]
  if (paint?.["fill-translate-anchor"]) linePaint["line-translate-anchor"] = paint["fill-translate-anchor"]
  return result
}

export function syncPresetLayers(style: StyleSpecificationWithId): StyleSpecificationWithId {
  if (!style.layers.some(l => l.metadata && (presetId(l) || isPresetOutline(l) || record(l.metadata)[strokeKey]))) return style
  const presets = new Map(readPresets(style.metadata).map(p => [p.id, p]))
  const layers: Layer[] = []
  const ids = new Set(style.layers.filter(l => !isPresetOutline(l)).map(l => l.id))
  for (let layer of style.layers) {
    if (isPresetOutline(layer)) continue
    const id = presetId(layer)
    const linked = id && presets.get(id)
    if (id && (!linked || !matches(layer, linked))) layer = detachPreset(layer)
    let stroke = fillStroke(layer)
    if (record(layer.metadata)[strokeKey] && (layer.type !== "fill" || layer.paint?.["fill-pattern"] !== undefined ||
      layer.paint?.["fill-outline-color"] !== undefined)) {
      layer = setBinding(layer)
      stroke = undefined
    }
    layers.push(layer)
    if (layer.type !== "fill" || !stroke || stroke.strokeWidth === 0) continue
    const base = outlinePrefix + layer.id
    let lineId = base
    for (let n = 2; ids.has(lineId); n++) lineId = base + "-" + n
    ids.add(lineId)
    const line = outline(layer, stroke, lineId)
    const existing = style.layers[layers.length]
    layers.push(existing && isEqual(existing, line) ? existing : line)
  }
  if (layers.length === style.layers.length && layers.every((l, i) => l === style.layers[i])) return style
  return { ...style, layers }
}

// The list and folders count editable layers, while selection and validation
// refer to indices in the full, exportable paint stack.
function projectLayers(all: Layer[]) {
  if (!all.some(isPresetOutline)) return { layers: all, paint: (i: number) => i, row: (i: number) => i }
  const paint: number[] = []
  const rows: number[] = []
  const layers = all.filter((layer, i) => {
    const visible = !isPresetOutline(layer)
    if (visible) paint.push(i)
    rows.push(paint.length - 1)
    return visible
  })
  return { layers, paint: (i: number) => paint[i] ?? -1, row: (i: number) => rows[i] ?? -1 }
}

const projections = new WeakMap<Layer[], ReturnType<typeof projectLayers>>()
export function editableLayers(layers: Layer[]) {
  let projection = projections.get(layers)
  if (!projection) {
    projection = projectLayers(layers)
    projections.set(layers, projection)
  }
  return projection
}
