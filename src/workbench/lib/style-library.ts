import { convertFilter } from "@maplibre/maplibre-gl-style-spec"
import type { FillLayerSpecification, LayerSpecification, LineLayerSpecification } from "maplibre-gl"
import type { StyleSpecificationWithId } from "./definitions"
import isEqual from "lodash.isequal"

import {
  copyStroke, isPresetColor, isStylePreset, portablePreset, supportsLayer, validStroke, type LineStroke, type StylePreset,
} from "./style-preset"
import { lineDetails, setLineProperties, type LineDetail } from "./preset-stroke"

export { isPresetColor, isStylePreset, portablePreset, type StylePreset } from "./style-preset"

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
const detailKey = "mapseek:line-detail"
type Layer = LayerSpecification

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function hasName(value: unknown): value is string {
  return typeof value === "string" && !!value.trim()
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

export function fillStroke(layer: Layer): LineStroke | undefined {
  const stroke = record(record(layer.metadata)[strokeKey])
  if (layer.type === "fill" && validStroke(stroke)) return stroke as LineStroke
}

function setBinding(layer: Layer, id?: string, stroke?: LineStroke): Layer {
  const metadata = { ...record(layer.metadata) }
  if (id) metadata[presetKey] = id
  else delete metadata[presetKey]
  if (stroke) metadata[strokeKey] = copyStroke(stroke)
  else delete metadata[strokeKey]
  if (layer.type !== "line") delete metadata[detailKey]
  return { ...layer, metadata }
}

export function detachPreset(layer: Layer): Layer {
  return setBinding(layer, undefined, fillStroke(layer))
}

export function setFillStroke(layer: FillLayerSpecification, stroke?: LineStroke): Layer {
  return setBinding(layer, undefined, stroke)
}

export function acceptsPreset(layer: Layer, preset: StylePreset) {
  return supportsLayer(preset, layer.type) && (layer.type !== "symbol" || !!layer.layout?.["text-field"])
}

export function applyPreset(layer: Layer, preset: SavedPreset): Layer {
  if (!acceptsPreset(layer, preset)) return layer
  if (layer.type === "symbol" && preset.type === "text") {
    const layout = { ...layer.layout, "text-size": preset.textSize }
    const paint = { ...layer.paint, "text-color": preset.textColor }
    if (preset.textFont) layout["text-font"] = [...preset.textFont]
    if (preset.letterSpacing !== undefined) layout["text-letter-spacing"] = preset.letterSpacing
    if (preset.lineHeight !== undefined) layout["text-line-height"] = preset.lineHeight
    if (preset.textRotate !== undefined) layout["text-rotate"] = preset.textRotate
    if (preset.textOpacity !== undefined) paint["text-opacity"] = preset.textOpacity
    if (preset.haloColor !== undefined) paint["text-halo-color"] = preset.haloColor
    if (preset.haloWidth !== undefined) paint["text-halo-width"] = preset.haloWidth
    if (preset.haloBlur !== undefined) paint["text-halo-blur"] = preset.haloBlur
    return setBinding({ ...layer, layout, paint }, preset.id)
  }
  if (layer.type === "fill" && (preset.type === "fill" || preset.type === undefined)) {
    const paint: NonNullable<FillLayerSpecification["paint"]> = { ...layer.paint }
    delete paint["fill-outline-color"]
    if (preset.fillPattern) {
      delete paint["fill-color"]
      paint["fill-pattern"] = preset.fillPattern
    } else {
      delete paint["fill-pattern"]
      paint["fill-color"] = preset.fillColor
    }
    if (preset.fillOpacity !== undefined) paint["fill-opacity"] = preset.fillOpacity
    return setBinding({ ...layer, paint }, preset.id, preset)
  }
  if (layer.type === "circle" && (preset.type === "point" || preset.type === undefined)) {
    const paint = {
      ...layer.paint, "circle-color": preset.fillColor, "circle-stroke-color": preset.strokeColor,
      "circle-stroke-width": preset.strokeWidth,
    }
    if (preset.type === "point") {
      paint["circle-radius"] = preset.radius
      if (preset.offsetX !== undefined || preset.offsetY !== undefined)
        paint["circle-translate"] = [preset.offsetX ?? 0, preset.offsetY ?? 0]
    }
    if (preset.fillOpacity !== undefined) paint["circle-opacity"] = preset.fillOpacity
    if (preset.strokeOpacity !== undefined) paint["circle-stroke-opacity"] = preset.strokeOpacity
    if (preset.blur !== undefined) paint["circle-blur"] = preset.blur
    return setBinding({ ...layer, paint }, preset.id)
  }
  if (layer.type === "line" && (preset.type === "line" || preset.type === undefined)) {
    const layout = { ...layer.layout }
    const paint = { ...layer.paint }
    setLineProperties(preset, paint, layout)
    const metadata = { ...record(layer.metadata) }
    delete metadata[detailKey]
    if (preset.type === "line") {
      if (preset.gradientColor) {
        delete paint["line-dasharray"]
        paint["line-gradient"] = ["interpolate", ["linear"], ["line-progress"], 0, preset.strokeColor, 1, preset.gradientColor]
      }
      const detail: LineDetail = {}
      if (preset.centerColor) detail.centerColor = preset.centerColor
      if (preset.arrowSpacing) detail.arrowSpacing = preset.arrowSpacing
      if (Object.keys(detail).length) metadata[detailKey] = detail
    }
    return setBinding({ ...layer, paint, metadata, ...(Object.keys(layout).length && { layout }) }, preset.id)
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
      const gradient = preset.type === "line" && preset.gradientColor && layer.type === "line"
      if (gradient && style.sources[layer.source]?.type !== "geojson") return detachPreset(layer)
      return acceptsPreset(layer, preset) ? applyPreset(layer, preset) : detachPreset(layer)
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
  // An older editor allowed area styles on circles. Keep those bindings visible
  // until the style is edited, without offering them for new point assignments.
  if (layer.type === "circle" && preset.type === "fill") {
    return layer.paint?.["circle-color"] === preset.fillColor && layer.paint["circle-stroke-color"] === preset.strokeColor &&
      layer.paint["circle-stroke-width"] === preset.strokeWidth
  }
  return acceptsPreset(layer, preset) && isEqual(layer, applyPreset(layer, preset))
}

export function isPresetOutline(layer: Layer) {
  return (layer.type === "line" || layer.type === "symbol") && layer.id.startsWith(outlinePrefix) && hasName(record(layer.metadata)[outlineKey])
}

// MapLibre fill-outline-color has no width control. Use an adjacent native line
// in the persisted document so consumers need no Mapseek renderer or plugin.
function outline(layer: FillLayerSpecification, stroke: LineStroke, id: string): LineLayerSpecification {
  const paint = layer.paint
  const layout: NonNullable<LineLayerSpecification["layout"]> = { "line-join": "round" }
  const linePaint: NonNullable<LineLayerSpecification["paint"]> = {}
  setLineProperties(stroke, linePaint, layout)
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
  if (stroke.strokeOpacity === undefined && paint?.["fill-opacity"] !== undefined) linePaint["line-opacity"] = paint["fill-opacity"]
  if (paint?.["fill-layer-opacity"] !== undefined) linePaint["line-layer-opacity"] = paint["fill-layer-opacity"]
  if (paint?.["fill-translate"]) linePaint["line-translate"] = paint["fill-translate"]
  if (paint?.["fill-translate-anchor"]) linePaint["line-translate-anchor"] = paint["fill-translate-anchor"]
  return result
}

export function syncPresetLayers(style: StyleSpecificationWithId): StyleSpecificationWithId {
  if (!style.layers.some(l => l.metadata && (presetId(l) || isPresetOutline(l) || record(l.metadata)[strokeKey] || record(l.metadata)[detailKey]))) return style
  const presets = new Map(readPresets(style.metadata).map(p => [p.id, p]))
  const layers: Layer[] = []
  const ids = new Set(style.layers.filter(l => !isPresetOutline(l)).map(l => l.id))
  function append(owner: string, detail: Layer) {
    const base = outlinePrefix + detail.id
    let id = base
    for (let n = 2; ids.has(id); n++) id = base + "-" + n
    ids.add(id)
    const next = { ...detail, id, metadata: { [outlineKey]: owner } }
    const existing = style.layers[layers.length]
    layers.push(existing && isEqual(existing, next) ? existing : next)
  }
  for (let layer of style.layers) {
    if (isPresetOutline(layer)) continue
    const id = presetId(layer)
    const linked = id && presets.get(id)
    if (id && (!linked || !matches(layer, linked))) layer = detachPreset(layer)
    let stroke = fillStroke(layer)
    if (record(layer.metadata)[strokeKey] && (layer.type !== "fill" ||
      layer.paint?.["fill-outline-color"] !== undefined)) {
      layer = setBinding(layer)
      stroke = undefined
    }
    layers.push(layer)
    if (layer.type === "fill" && stroke && (stroke.strokeWidth > 0 || stroke.widthAtZoom18)) {
      append(layer.id, outline(layer, stroke, layer.id))
    } else if (layer.type === "line" && record(layer.metadata)[detailKey]) {
      const detail = record(record(layer.metadata)[detailKey])
      const settings: LineDetail = {}
      if (isPresetColor(detail.centerColor)) settings.centerColor = detail.centerColor
      if (typeof detail.arrowSpacing === "number" && Number.isFinite(detail.arrowSpacing) && detail.arrowSpacing > 0)
        settings.arrowSpacing = detail.arrowSpacing
      for (const child of lineDetails(layer, settings)) append(layer.id, child)
    }
  }
  if (layers.length === style.layers.length && layers.every((l, i) => l === style.layers[i])) return style
  return { ...style, layers }
}

export function presetGroupEnd(layers: Layer[], index: number) {
  let end = index + 1
  while (end < layers.length && isPresetOutline(layers[end]) &&
    record(layers[end].metadata)[outlineKey] === layers[index]?.id) end++
  return end
}

// A local edit starts from the already synchronized document. An owner and
// its adjacent details can be rebuilt in isolation only if they keep their
// exact IDs and positions. Otherwise resolve names against the whole stack.
export function syncEditedLayer(previous: StyleSpecificationWithId, style: StyleSpecificationWithId, index: number) {
  const { layers } = style
  const layer = layers[index]
  if (!layer || layer.id !== previous.layers[index]?.id || layer.type !== previous.layers[index].type || isPresetOutline(layer) ||
      previous.metadata !== style.metadata || layers.length !== previous.layers.length ||
      layers.some((item, i) => i !== index && item !== previous.layers[i])) {
    return syncPresetLayers(style)
  }

  const end = presetGroupEnd(layers, index)
  const group = layers.slice(index, end)
  const next = syncPresetLayers({ ...style, layers: group }).layers
  if (next === group) return style
  if (next.length !== group.length || next.some((item, i) => item.id !== group[i].id)) {
    return syncPresetLayers(style)
  }
  const updated = layers.slice()
  for (const [i, item] of next.entries()) updated[index + i] = item
  return { ...style, layers: updated }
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
