import { Color } from "@maplibre/maplibre-gl-style-spec"
import type { LayerSpecification } from "maplibre-gl"

export const presetTypes = ["point", "line", "fill", "text"] as const
export type PresetType = typeof presetTypes[number]
export const lineStyles = ["solid", "short-dash", "long-dash", "dot", "dash-dot", "double", "custom"] as const
export type LineStyle = typeof lineStyles[number]

export type Stroke = { strokeColor: string; strokeWidth: number; strokeOpacity?: number }
export type LineStroke = Stroke & {
  lineStyle?: LineStyle
  dashArray?: number[]
  lineCap?: "butt" | "round" | "square"
  lineJoin?: "round" | "bevel" | "miter"
  gapWidth?: number
  offset?: number
  blur?: number
  widthAtZoom18?: number
}

export type PointPreset = Stroke & {
  type: "point"
  radius: number
  offsetX?: number
  offsetY?: number
  fillColor: string
  fillOpacity?: number
  blur?: number
}
export type LinePreset = LineStroke & {
  type: "line"
  centerColor?: string
  gradientColor?: string
  arrowSpacing?: number
}
export type AreaPreset = LineStroke & {
  // The first library format had no type and applied to fills, circles and lines.
  type?: "fill"
  fillColor: string
  fillOpacity?: number
  fillPattern?: string
}
export type TextPreset = {
  type: "text"
  textColor: string
  textSize: number
  textOpacity?: number
  textFont?: string[]
  haloColor?: string
  haloWidth?: number
  haloBlur?: number
  letterSpacing?: number
  lineHeight?: number
  textRotate?: number
}

export type StylePreset = { name: string } & (PointPreset | LinePreset | AreaPreset | TextPreset)

export function presetTypeForLayer(type: LayerSpecification["type"]): PresetType | undefined {
  if (type === "circle") return "point"
  if (type === "symbol") return "text"
  if (type === "fill" || type === "line") return type
}

export function supportsLayer(preset: StylePreset, type: LayerSpecification["type"]): boolean {
  return preset.type === undefined
    ? type === "fill" || type === "circle" || type === "line"
    : preset.type === presetTypeForLayer(type)
}

export function strokeDashes(stroke: LineStroke): number[] | undefined {
  switch (stroke.lineStyle) {
    case "short-dash": return [2, 2]
    case "long-dash": return [6, 3]
    case "dot": return [0, 2.5]
    case "dash-dot": return [5, 2, 0, 2]
    case "custom": return stroke.dashArray
    default: return undefined
  }
}

export function strokeCap(stroke: LineStroke) {
  return stroke.lineStyle === "dot" || stroke.lineStyle === "dash-dot" ? "round" : stroke.lineCap ?? "butt"
}

function name(value: unknown): value is string {
  return typeof value === "string" && !!value.trim()
}

export function isPresetColor(value: unknown): value is string {
  return typeof value === "string" && !!Color.parse(value)
}

const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v)
const positive = (v: unknown) => number(v) && v > 0
const nonnegative = (v: unknown) => number(v) && v >= 0
const opacity = (v: unknown) => number(v) && v >= 0 && v <= 1
const oneOf = (values: readonly string[]) => (v: unknown) => typeof v === "string" && values.includes(v)

export function validDashes(value: unknown): value is number[] {
  return Array.isArray(value) && value.length >= 2 && value.length % 2 === 0 &&
    value.every(nonnegative) && value.some(positive)
}

const strokeFields = { strokeColor: isPresetColor, strokeWidth: nonnegative, strokeOpacity: opacity }
const lineFields = {
  ...strokeFields, lineStyle: oneOf(lineStyles), dashArray: validDashes,
  lineCap: oneOf(["butt", "round", "square"]), lineJoin: oneOf(["miter", "round", "bevel"]),
  offset: number, gapWidth: positive, widthAtZoom18: nonnegative, blur: nonnegative,
}
const fillFields = { fillColor: isPresetColor, fillOpacity: opacity }
const fields = {
  point: { ...strokeFields, ...fillFields, radius: positive, blur: nonnegative, offsetX: number, offsetY: number },
  fill: { ...lineFields, ...fillFields, fillPattern: name },
  line: { ...lineFields, centerColor: isPresetColor, gradientColor: isPresetColor, arrowSpacing: positive },
  text: {
    textColor: isPresetColor, textSize: positive, textOpacity: opacity,
    textFont: (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(name),
    haloColor: isPresetColor, haloWidth: nonnegative, haloBlur: nonnegative,
    letterSpacing: number, lineHeight: positive, textRotate: number,
  },
}

function checkFields(item: Record<string, unknown>, checks: Record<string, (v: unknown) => boolean>) {
  return Object.entries(checks).every(([key, check]) => item[key] === undefined || check(item[key]))
}

export function validStroke(item: Record<string, unknown>) {
  if (!isPresetColor(item.strokeColor) || !nonnegative(item.strokeWidth) || !checkFields(item, lineFields)) return false
  if ((item.lineStyle === "custom") !== (item.dashArray !== undefined)) return false
  if (item.gapWidth !== undefined && item.lineStyle !== "double") return false
  return true
}

export function isStylePreset(value: unknown): value is StylePreset {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const item = value as Record<string, unknown>
  if (!name(item.name)) return false
  if (item.type === "text") return isPresetColor(item.textColor) && positive(item.textSize) && checkFields(item, fields.text)
  if (!validStroke(item)) return false
  if (item.type === "line") {
    if (item.fillColor !== undefined || !checkFields(item, fields.line)) return false
    if (item.centerColor !== undefined && item.lineStyle !== "double") return false
    return item.gradientColor === undefined || item.lineStyle === "solid" || item.lineStyle === undefined
  }
  if (!isPresetColor(item.fillColor)) return false
  if (item.type === "point") return positive(item.radius) && checkFields(item, fields.point)
  return (item.type === undefined || item.type === "fill") && checkFields(item, fields.fill)
}

// Whitelist fields at every portable boundary. Never hand out references to style arrays.
function copyFields(value: object, keys: object) {
  const result: Record<string, unknown> = {}
  for (const key of Object.keys(keys)) {
    const entry = (value as Record<string, unknown>)[key]
    if (entry !== undefined) result[key] = Array.isArray(entry) ? [...entry] : entry
  }
  return result
}

export function copyStroke(stroke: LineStroke): LineStroke {
  return copyFields(stroke, lineFields) as LineStroke
}

export function portablePreset(preset: StylePreset): StylePreset {
  const { type, name } = preset
  return { name: name.trim(), ...(type && { type }), ...copyFields(preset, fields[type ?? "fill"]) } as StylePreset
}
