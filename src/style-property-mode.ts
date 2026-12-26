import {
  createPropertyExpression,
  isExpression,
  function as styleFunction,
} from "@maplibre/maplibre-gl-style-spec"
import { convertTokenString, findDefaultFromSpec } from "./spec-helper.js"
import type { StyleFieldSpec } from "./style-spec-types.js"
import { validateSpecValue } from "./spec-validation.js"

export type StyleModeId =
  | "fixed"
  | "zoom"
  | "property"
  | "zoom_property"
  | "line_gradient"
  | "expression"

export type ColorSpaceMode = "rgb" | "lab" | "hcl"
export type ZoomMethod = "linear" | "exponential" | "cubic-bezier" | "step"
export type PropertyStrategy = "match" | "interpolate" | "step" | "identity" | "case"

export type ZoomStop = {
  zoom: number
  value: unknown
}

export type PropertyCategoryRow = {
  keys: Array<string | number | boolean>
  value: unknown
}

export type PropertyNumericStop = {
  input: number
  value: unknown
}

export type PropertyCaseRule = {
  condition: unknown
  value: unknown
}

export type ZoomPropertyMatrixRow = {
  keys: Array<string | number | boolean>
  values: unknown[]
}

export type PropertyStyleModel =
  | {
      mode: "fixed"
      value: unknown
    }
  | {
      mode: "zoom"
      method: ZoomMethod
      colorSpace: ColorSpaceMode
      base: number
      bezier: [number, number, number, number]
      defaultValue?: unknown
      stops: ZoomStop[]
    }
  | {
      mode: "property"
      strategy: PropertyStrategy
      identityOperator?: "coalesce" | "number" | "string" | "color" | "boolean"
      property: string
      interpolation: "linear" | "exponential"
      base: number
      colorSpace: ColorSpaceMode
      categories: PropertyCategoryRow[]
      stops: PropertyNumericStop[]
      cases: PropertyCaseRule[]
      defaultValue: unknown
    }
  | {
      mode: "zoom_property"
      variant: "numeric_grid" | "matrix" | "per_zoom"
      zoomMethod: "linear" | "exponential" | "step"
      zoomBase: number
      colorSpace: ColorSpaceMode
      property: string
      propertyMethod: "linear" | "exponential" | "step"
      propertyBase: number
      zoomLevels: number[]
      defaultZoomValue?: unknown
      propertyStops: number[]
      gridValues: unknown[][]
      matrixRows: ZoomPropertyMatrixRow[]
      matrixFallback: unknown[]
      perZoomStops: ZoomStop[]
    }
  | {
      mode: "line_gradient"
      colorSpace: ColorSpaceMode
      stops: Array<{ progress: number; color: string }>
    }
  | {
      mode: "expression"
      raw: unknown
    }

export type SupportedStyleModes = {
  zoom: boolean
  property: boolean
  zoomProperty: boolean
  lineGradient: boolean
  expression: boolean
  interpolated: boolean
  dataDriven: boolean
  transition: boolean
}

const INTERPOLATE_OPS = new Set(["interpolate", "interpolate-lab", "interpolate-hcl"])

function colorSpaceFromOp(op: string): ColorSpaceMode {
  if (op === "interpolate-lab") return "lab"
  if (op === "interpolate-hcl") return "hcl"
  return "rgb"
}

function opFromColorSpace(colorSpace: ColorSpaceMode): string {
  if (colorSpace === "lab") return "interpolate-lab"
  if (colorSpace === "hcl") return "interpolate-hcl"
  return "interpolate"
}

function isTokenStringLiteral(value: unknown, fieldSpec: StyleFieldSpec | undefined): boolean {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value[0] === "literal" &&
    !!fieldSpec?.tokens &&
    typeof value[1] === "string" &&
    /{[^{}]+}/.test(value[1])
  )
}

export function isLegacyStyleFunction(value: unknown): boolean {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false
  const obj = value as Record<string, unknown>
  if (obj.type === "identity" && "property" in obj) return true
  return Array.isArray(obj.stops) && obj.stops.length > 0
}

/**
 * Derive dynamic styling capabilities strictly from the MapLibre field spec.
 */
export function getSupportedStyleModes(
  fieldSpec: StyleFieldSpec | undefined,
  fieldName?: string,
): SupportedStyleModes {
  const expr = fieldSpec?.expression
  if (!expr) {
    return {
      zoom: false,
      property: false,
      zoomProperty: false,
      lineGradient: false,
      expression: false,
      interpolated: false,
      dataDriven: false,
      transition: Boolean(fieldSpec?.transition),
    }
  }
  const params: string[] = Array.isArray(expr.parameters) ? expr.parameters : []
  const propertyType =
    typeof fieldSpec?.["property-type"] === "string" ? fieldSpec["property-type"] : ""
  const dataDriven =
    propertyType === "data-driven" ||
    propertyType === "cross-faded-data-driven" ||
    params.includes("feature")
  const supportsZoom = params.includes("zoom")
  const supportsLineProgress =
    fieldName === "line-gradient" || params.includes("line-progress")

  return {
    zoom: supportsZoom,
    property: dataDriven,
    zoomProperty: supportsZoom && dataDriven,
    lineGradient: supportsLineProgress,
    expression: true,
    interpolated: Boolean(expr.interpolated),
    dataDriven,
    transition: Boolean(fieldSpec?.transition),
  }
}

export function supportsAdvancedStyling(
  fieldSpec: StyleFieldSpec | undefined,
  fieldName?: string,
  options?: { hasTransitionHandler?: boolean },
): boolean {
  const supported = getSupportedStyleModes(fieldSpec, fieldName)
  const hasVisualModes =
    supported.zoom || supported.property || supported.zoomProperty || supported.lineGradient
  const isColorRamp = fieldSpec?.["property-type"] === "color-ramp"
  const hasTransition = supported.transition && (options?.hasTransitionHandler ?? true)
  return hasVisualModes || isColorRamp || hasTransition
}

export function isStyleList(spec?: StyleFieldSpec) {
  return spec?.type === "variableAnchorOffsetCollection" ||
    (spec?.type === "array" && spec.value === "enum" && !spec.length)
}

export function getExpressionDefaultValue(fieldSpec: StyleFieldSpec | undefined, fieldName?: string): unknown {
  if (fieldName === "line-dasharray") return [2, 2]
  if (fieldSpec?.type === "resolvedImage") return ""
  if (fieldSpec?.type === "formatted") return ""
  if (fieldSpec?.type === "numberArray") return [0]
  if (fieldSpec?.type === "colorArray") return ["#000000"]
  if (fieldSpec?.type === "padding") return [0, 0, 0, 0]
  if (fieldSpec?.type === "variableAnchorOffsetCollection") return ["center", [0, 0]]
  if (fieldSpec?.type === "array" && !fieldSpec?.length) {
    if (fieldSpec.value === "enum") return fieldSpec.default ?? [Object.keys(fieldSpec.values ?? {})[0] ?? ""]
    return fieldSpec.value === "number" ? [1] : [""]
  }
  const fallback = findDefaultFromSpec(fieldSpec ?? {})
  if (isExpression(fallback)) {
    return findDefaultFromSpec({ ...fieldSpec, default: undefined })
  }
  return fallback
}

function unwrapOutputLiteral(val: unknown, fieldSpec: StyleFieldSpec | undefined): unknown {
  if (Array.isArray(val) && val.length === 2 && val[0] === "literal") {
    if (isTokenStringLiteral(val, fieldSpec)) return val
    return val[1]
  }
  return val
}

function wrapOutputValue(val: unknown, fieldSpec: StyleFieldSpec | undefined): unknown {
  if (val === undefined) {
    return wrapOutputValue(getExpressionDefaultValue(fieldSpec), fieldSpec)
  }
  if (isExpression(val)) return val
  if (Array.isArray(val)) {
    return ["literal", val]
  }
  if (fieldSpec?.type === "padding" && typeof val === "number") {
    return ["literal", [val, val, val, val]]
  }
  if (
    fieldSpec?.type === "numberArray" ||
    fieldSpec?.type === "colorArray" ||
    fieldSpec?.type === "variableAnchorOffsetCollection"
  ) {
    return ["literal", Array.isArray(val) ? val : [val]]
  }
  return val
}

function isStaticOutput(val: unknown, fieldSpec: StyleFieldSpec | undefined): boolean {
  if (!isExpression(val)) return true
  if (Array.isArray(val) && val.length === 2 && val[0] === "literal") {
    return !isTokenStringLiteral(val, fieldSpec)
  }
  return false
}

function isGetFieldExpr(val: unknown): val is ["get", string] {
  return (
    Array.isArray(val) &&
    val.length === 2 &&
    val[0] === "get" &&
    typeof val[1] === "string"
  )
}

function parseMatchOutput(
  expr: unknown,
  fieldSpec: StyleFieldSpec | undefined,
): { property: string; rows: PropertyCategoryRow[]; fallback: unknown } | null {
  if (!Array.isArray(expr) || expr[0] !== "match" || expr.length < 5) return null
  if (!isGetFieldExpr(expr[1])) return null
  if ((expr.length - 3) % 2 !== 0) return null
  const property = expr[1][1]
  const rows: PropertyCategoryRow[] = []
  for (let i = 2; i < expr.length - 1; i += 2) {
    const rawKey = expr[i]
    const keys = Array.isArray(rawKey) ? rawKey : [rawKey]
    if (
      !keys.every((k) => ["string", "number", "boolean"].includes(typeof k)) ||
      keys.length === 0
    ) {
      return null
    }
    const output = unwrapOutputLiteral(expr[i + 1], fieldSpec)
    if (!isStaticOutput(output, fieldSpec)) return null
    rows.push({ keys, value: output })
  }
  const fallback = unwrapOutputLiteral(expr[expr.length - 1], fieldSpec)
  if (!isStaticOutput(fallback, fieldSpec)) return null
  return { property, rows, fallback }
}

function parseZoomSpec(
  expr: unknown[],
): {
  kind: "interpolate" | "step"
  method: ZoomMethod
  colorSpace: ColorSpaceMode
  base: number
  bezier: [number, number, number, number]
  defaultValue?: unknown
  pairsStartIndex: number
} | null {
  const op = expr[0]
  if (typeof op === "string" && INTERPOLATE_OPS.has(op) && expr.length >= 6) {
    const interp = expr[1]
    const input = expr[2]
    if (!Array.isArray(interp) || !Array.isArray(input) || input[0] !== "zoom") return null
    if ((expr.length - 3) % 2 !== 0) return null
    const methodName = interp[0]
    if (methodName === "linear") {
      return {
        kind: "interpolate",
        method: "linear",
        colorSpace: colorSpaceFromOp(op),
        base: 1,
        bezier: [0, 0, 1, 1],
        pairsStartIndex: 3,
      }
    }
    if (methodName === "exponential") {
      return {
        kind: "interpolate",
        method: "exponential",
        colorSpace: colorSpaceFromOp(op),
        base: typeof interp[1] === "number" ? interp[1] : 1,
        bezier: [0, 0, 1, 1],
        pairsStartIndex: 3,
      }
    }
    if (methodName === "cubic-bezier" && interp.length >= 5) {
      return {
        kind: "interpolate",
        method: "cubic-bezier",
        colorSpace: colorSpaceFromOp(op),
        base: 1,
        bezier: [
          Number.isFinite(interp[1]) ? Number(interp[1]) : 0,
          Number.isFinite(interp[2]) ? Number(interp[2]) : 0,
          Number.isFinite(interp[3]) ? Number(interp[3]) : 1,
          Number.isFinite(interp[4]) ? Number(interp[4]) : 1,
        ],
        pairsStartIndex: 3,
      }
    }
  }
  if (op === "step" && expr.length >= 5) {
    const input = expr[1]
    if (!Array.isArray(input) || input[0] !== "zoom") return null
    if ((expr.length - 3) % 2 !== 0) return null
    return {
      kind: "step",
      method: "step",
      colorSpace: "rgb",
      base: 1,
      bezier: [0, 0, 1, 1],
      defaultValue: expr[2],
      pairsStartIndex: 3,
    }
  }
  return null
}

function sameKeyList(a: Array<string | number | boolean>, b: Array<string | number | boolean>) {
  return a.length === b.length && a.every((item, index) => item === b[index])
}

function sameNumberList(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((v, idx) => v === b[idx])
}

function parseNumericPropertyOutput(
  expr: unknown,
  fieldSpec: StyleFieldSpec | undefined,
): {
  property: string
  method: "linear" | "exponential" | "step"
  base: number
  stops: number[]
  values: unknown[]
} | null {
  if (!Array.isArray(expr)) return null
  const op = expr[0]
  if (typeof op === "string" && INTERPOLATE_OPS.has(op) && expr.length >= 7) {
    const interp = expr[1]
    const input = expr[2]
    if (!Array.isArray(interp) || !isGetFieldExpr(input) || (expr.length - 3) % 2 !== 0) {
      return null
    }
    const method = interp[0]
    if (method !== "linear" && method !== "exponential") return null
    const stops: number[] = []
    const values: unknown[] = []
    for (let i = 3; i < expr.length; i += 2) {
      const x = expr[i]
      const out = unwrapOutputLiteral(expr[i + 1], fieldSpec)
      if (typeof x !== "number" || !isStaticOutput(out, fieldSpec)) return null
      stops.push(x)
      values.push(out)
    }
    return {
      property: input[1],
      method,
      base: method === "exponential" && typeof interp[1] === "number" ? interp[1] : 1,
      stops,
      values,
    }
  }
  if (op === "step" && expr.length >= 5 && isGetFieldExpr(expr[1]) && (expr.length - 3) % 2 === 0) {
    const firstVal = unwrapOutputLiteral(expr[2], fieldSpec)
    if (!isStaticOutput(firstVal, fieldSpec)) return null
    const stops: number[] = [Number(expr[3]) - 1]
    const values: unknown[] = [firstVal]
    for (let i = 3; i < expr.length; i += 2) {
      const x = expr[i]
      const out = unwrapOutputLiteral(expr[i + 1], fieldSpec)
      if (typeof x !== "number" || !isStaticOutput(out, fieldSpec)) return null
      stops.push(x)
      values.push(out)
    }
    // Shift sentinel stop if first threshold is > 0 so stops stay tidy when possible.
    if (stops.length >= 2 && expr[3] > 0) {
      stops[0] = 0
    }
    return {
      property: expr[1][1],
      method: "step",
      base: 1,
      stops,
      values,
    }
  }
  return null
}

function tryParseZoomPropertyNumericGrid(
  zoomSpec: NonNullable<ReturnType<typeof parseZoomSpec>>,
  rawStops: Array<{ zoom: number; value: unknown }>,
  fieldSpec: StyleFieldSpec | undefined,
): PropertyStyleModel | null {
  if (zoomSpec.method === "cubic-bezier" || zoomSpec.kind === "step") return null
  const validOutputs: Array<{
    zoom: number
    parsed: NonNullable<ReturnType<typeof parseNumericPropertyOutput>>
  }> = []
  for (const stop of rawStops) {
    const parsed = parseNumericPropertyOutput(stop.value, fieldSpec)
    if (parsed === null) return null
    // A grid shares one color space between the zoom and property curves.
    if (parsed.method !== "step" && Array.isArray(stop.value) &&
        colorSpaceFromOp(stop.value[0]) !== zoomSpec.colorSpace) return null
    validOutputs.push({ zoom: stop.zoom, parsed })
  }
  if (validOutputs.length === 0) return null
  const first = validOutputs[0].parsed
  if (
    !validOutputs.every(
      (item) =>
        item.parsed.property === first.property &&
        item.parsed.method === first.method &&
        item.parsed.base === first.base &&
        sameNumberList(item.parsed.stops, first.stops),
    )
  ) {
    return null
  }
  const zoomLevels = validOutputs.map((item) => item.zoom)
  const gridValues = validOutputs.map((item) => item.parsed.values)
  const fallback = getExpressionDefaultValue(fieldSpec)
  return {
    mode: "zoom_property",
    variant: "numeric_grid",
    zoomMethod: zoomSpec.method,
    zoomBase: zoomSpec.base,
    colorSpace: zoomSpec.colorSpace,
    property: first.property,
    propertyMethod: first.method,
    propertyBase: first.base,
    zoomLevels,
    defaultZoomValue: undefined,
    propertyStops: [...first.stops],
    gridValues,
    matrixRows: [
      {
        keys: ["category"],
        values: zoomLevels.map(() => fallback),
      },
    ],
    matrixFallback: zoomLevels.map(() => fallback),
    perZoomStops: rawStops.map((s) => ({
      zoom: s.zoom,
      value: unwrapOutputLiteral(s.value, fieldSpec),
    })),
  }
}

function tryParseZoomPropertyMatrix(
  zoomSpec: NonNullable<ReturnType<typeof parseZoomSpec>>,
  rawStops: Array<{ zoom: number; value: unknown }>,
  fieldSpec: StyleFieldSpec | undefined,
): PropertyStyleModel | null {
  if (zoomSpec.method === "cubic-bezier") return null
  const parsedMatches = rawStops.map((stop) => ({
    zoom: stop.zoom,
    raw: stop.value,
    match: parseMatchOutput(stop.value, fieldSpec),
  }))

  const matchEntries = parsedMatches.filter(
    (
      item,
    ): item is (typeof parsedMatches)[number] & {
      match: NonNullable<(typeof parsedMatches)[number]["match"]>
    } => item.match !== null,
  )
  if (matchEntries.length === 0) return null

  const property = matchEntries[0].match.property
  if (!matchEntries.every((item) => item.match.property === property)) return null

  const templateRows = matchEntries[0].match.rows
  const compatible = parsedMatches.every((item) => {
    if (item.match) {
      if (item.match.rows.length !== templateRows.length) return false
      return item.match.rows.every((row, idx) => sameKeyList(row.keys, templateRows[idx].keys))
    }
    return isStaticOutput(unwrapOutputLiteral(item.raw, fieldSpec), fieldSpec)
  })
  if (!compatible) return null

  // For step mode, also ensure defaultValue is static or matches the same structure.
  let defaultZoomValue: unknown
  if (zoomSpec.kind === "step") {
    const defMatch = parseMatchOutput(zoomSpec.defaultValue, fieldSpec)
    if (defMatch) {
      if (
        defMatch.property !== property ||
        defMatch.rows.length !== templateRows.length ||
        !defMatch.rows.every((row, idx) => sameKeyList(row.keys, templateRows[idx].keys))
      ) {
        return null
      }
      defaultZoomValue = zoomSpec.defaultValue
    } else if (isStaticOutput(unwrapOutputLiteral(zoomSpec.defaultValue, fieldSpec), fieldSpec)) {
      defaultZoomValue = unwrapOutputLiteral(zoomSpec.defaultValue, fieldSpec)
    } else {
      return null
    }
  }

  const zoomLevels = parsedMatches.map((item) => item.zoom)
  const matrixRows: ZoomPropertyMatrixRow[] = templateRows.map((row, rowIdx) => ({
    keys: [...row.keys],
    values: parsedMatches.map((item) =>
      item.match ? item.match.rows[rowIdx].value : unwrapOutputLiteral(item.raw, fieldSpec),
    ),
  }))
  const matrixFallback = parsedMatches.map((item) =>
    item.match ? item.match.fallback : unwrapOutputLiteral(item.raw, fieldSpec),
  )

  return {
    mode: "zoom_property",
    variant: "matrix",
    zoomMethod: zoomSpec.method,
    zoomBase: zoomSpec.base,
    colorSpace: zoomSpec.colorSpace,
    property,
    propertyMethod: "linear",
    propertyBase: 1,
    zoomLevels,
    defaultZoomValue,
    propertyStops: [0, 50, 100],
    gridValues: [],
    matrixRows,
    matrixFallback,
    perZoomStops: rawStops.map((s) => ({
      zoom: s.zoom,
      value: unwrapOutputLiteral(s.value, fieldSpec),
    })),
  }
}

function parsePropertyExpression(expr: unknown[], fieldSpec: StyleFieldSpec | undefined): PropertyStyleModel | null {
  const op = expr[0]
  if (isGetFieldExpr(expr)) {
    return {
      mode: "property",
      strategy: "identity",
      property: expr[1],
      interpolation: "linear",
      base: 1,
      colorSpace: "rgb",
      categories: [{ keys: ["value"], value: getExpressionDefaultValue(fieldSpec) }],
      stops: [
        { input: 0, value: getExpressionDefaultValue(fieldSpec) },
        { input: 100, value: getExpressionDefaultValue(fieldSpec) },
      ],
      cases: [{ condition: ["==", ["get", expr[1]], ""], value: getExpressionDefaultValue(fieldSpec) }],
      defaultValue: undefined,
    }
  }
  if (
    (op === "coalesce" || op === "number" || op === "string" || op === "color" || op === "boolean") &&
    (expr.length === 2 || expr.length === 3) &&
    isGetFieldExpr(expr[1])
  ) {
    const fallback = expr.length === 3 ? unwrapOutputLiteral(expr[2], fieldSpec) : undefined
    if (fallback === undefined || isStaticOutput(fallback, fieldSpec)) {
      const displayFallback = fallback ?? getExpressionDefaultValue(fieldSpec)
      return {
        mode: "property",
        strategy: "identity",
        identityOperator: op,
        property: expr[1][1],
        interpolation: "linear",
        base: 1,
        colorSpace: "rgb",
        categories: [{ keys: ["value"], value: displayFallback }],
        stops: [
          { input: 0, value: displayFallback },
          { input: 100, value: displayFallback },
        ],
        cases: [{ condition: ["==", ["get", expr[1][1]], ""], value: displayFallback }],
        defaultValue: fallback,
      }
    }
  }

  const matched = parseMatchOutput(expr, fieldSpec)
  if (matched) {
    return {
      mode: "property",
      strategy: "match",
      property: matched.property,
      interpolation: "linear",
      base: 1,
      colorSpace: "rgb",
      categories: matched.rows,
      stops: [
        { input: 0, value: matched.fallback },
        { input: 100, value: matched.fallback },
      ],
      cases: [
        {
          condition: ["==", ["get", matched.property], matched.rows[0]?.keys[0] ?? ""],
          value: matched.rows[0]?.value ?? matched.fallback,
        },
      ],
      defaultValue: matched.fallback,
    }
  }

  if (typeof op === "string" && INTERPOLATE_OPS.has(op) && expr.length >= 6) {
    const interp = expr[1]
    const input = expr[2]
    if (Array.isArray(interp) && isGetFieldExpr(input) && (expr.length - 3) % 2 === 0) {
      const method = interp[0]
      if (method === "linear" || method === "exponential") {
        const stops: PropertyNumericStop[] = []
        for (let i = 3; i < expr.length; i += 2) {
          const threshold = expr[i]
          const out = unwrapOutputLiteral(expr[i + 1], fieldSpec)
          if (typeof threshold !== "number" || !isStaticOutput(out, fieldSpec)) return null
          stops.push({ input: threshold, value: out })
        }
        return {
          mode: "property",
          strategy: "interpolate",
          property: input[1],
          interpolation: method,
          base: method === "exponential" && typeof interp[1] === "number" ? interp[1] : 1,
          colorSpace: colorSpaceFromOp(op),
          categories: [{ keys: ["value"], value: stops[0]?.value ?? getExpressionDefaultValue(fieldSpec) }],
          stops,
          cases: [
            {
              condition: [">=", ["get", input[1]], stops[0]?.input ?? 0],
              value: stops[0]?.value ?? getExpressionDefaultValue(fieldSpec),
            },
          ],
          defaultValue: stops[0]?.value ?? getExpressionDefaultValue(fieldSpec),
        }
      }
    }
  }

  if (op === "step" && expr.length >= 5 && isGetFieldExpr(expr[1]) && (expr.length - 3) % 2 === 0) {
    const defaultValue = unwrapOutputLiteral(expr[2], fieldSpec)
    if (!isStaticOutput(defaultValue, fieldSpec)) return null
    const stops: PropertyNumericStop[] = []
    for (let i = 3; i < expr.length; i += 2) {
      const threshold = expr[i]
      const out = unwrapOutputLiteral(expr[i + 1], fieldSpec)
      if (typeof threshold !== "number" || !isStaticOutput(out, fieldSpec)) return null
      stops.push({ input: threshold, value: out })
    }
    return {
      mode: "property",
      strategy: "step",
      property: expr[1][1],
      interpolation: "linear",
      base: 1,
      colorSpace: "rgb",
      categories: [{ keys: ["value"], value: defaultValue }],
      stops,
      cases: [{ condition: [">=", ["get", expr[1][1]], stops[0]?.input ?? 0], value: defaultValue }],
      defaultValue,
    }
  }

  if (op === "case" && expr.length >= 4 && (expr.length - 2) % 2 === 0) {
    const cases: PropertyCaseRule[] = []
    for (let i = 1; i < expr.length - 1; i += 2) {
      const out = unwrapOutputLiteral(expr[i + 1], fieldSpec)
      if (!isStaticOutput(out, fieldSpec)) return null
      cases.push({ condition: expr[i], value: out })
    }
    const defaultValue = unwrapOutputLiteral(expr[expr.length - 1], fieldSpec)
    if (!isStaticOutput(defaultValue, fieldSpec)) return null
    const firstField = extractFirstGetField(cases[0]?.condition) ?? ""
    return {
      mode: "property",
      strategy: "case",
      property: firstField,
      interpolation: "linear",
      base: 1,
      colorSpace: "rgb",
      categories: [{ keys: ["value"], value: defaultValue }],
      stops: [
        { input: 0, value: defaultValue },
        { input: 100, value: defaultValue },
      ],
      cases,
      defaultValue,
    }
  }

  return null
}

function extractFirstGetField(node: unknown): string | null {
  if (!Array.isArray(node)) return null
  if (isGetFieldExpr(node)) return node[1]
  for (const item of node) {
    const found = extractFirstGetField(item)
    if (found) return found
  }
  return null
}

function parseLineGradientExpression(expr: unknown[]): PropertyStyleModel | null {
  const op = expr[0]
  if (typeof op !== "string" || !INTERPOLATE_OPS.has(op) || expr.length < 7) return null
  const interp = expr[1]
  const input = expr[2]
  if (!Array.isArray(interp) || interp[0] !== "linear") return null
  if (!Array.isArray(input) || input[0] !== "line-progress") return null
  if ((expr.length - 3) % 2 !== 0) return null
  const stops: Array<{ progress: number; color: string }> = []
  for (let i = 3; i < expr.length; i += 2) {
    if (typeof expr[i] !== "number" || typeof expr[i + 1] !== "string") return null
    stops.push({ progress: expr[i] as number, color: expr[i + 1] as string })
  }
  return {
    mode: "line_gradient",
    colorSpace: colorSpaceFromOp(op),
    stops,
  }
}

/**
 * Parse any MapLibre style property value (fixed primitive/array, legacy function, or expression)
 * into a unified discriminated union model.
 */
export function parsePropertyStyle(
  value: unknown,
  fieldSpec: StyleFieldSpec | undefined,
  fieldName?: string,
): PropertyStyleModel {
  if (value === undefined) {
    return { mode: "fixed", value: undefined }
  }

  // Convert legacy Mapbox function objects cleanly into expressions first.
  let normalized = value
  if (isLegacyStyleFunction(value)) {
    try {
      normalized = styleFunction.convertFunction(
        value as Parameters<typeof styleFunction.convertFunction>[0],
        fieldSpec as Parameters<typeof styleFunction.convertFunction>[1],
      )
    } catch {
      return { mode: "expression", raw: value }
    }
  }

  if (!isExpression(normalized)) {
    return { mode: "fixed", value: normalized }
  }

  if (!Array.isArray(normalized)) {
    return { mode: "expression", raw: normalized }
  }

  // Token literals like ["literal", "Road {name}"] stay expression mode so they are not unwrapped lossily.
  if (isTokenStringLiteral(normalized, fieldSpec)) {
    return { mode: "expression", raw: normalized }
  }

  if (normalized.length === 2 && normalized[0] === "literal" && !fieldSpec?.tokens) {
    return { mode: "fixed", value: normalized[1] }
  }

  if (fieldName === "line-gradient") {
    const grad = parseLineGradientExpression(normalized)
    if (grad) return grad
  }

  const zoomSpec = parseZoomSpec(normalized)
  if (zoomSpec) {
    const rawStops: Array<{ zoom: number; value: unknown }> = []
    let validStops = true
    for (let i = zoomSpec.pairsStartIndex; i < normalized.length; i += 2) {
      const z = normalized[i]
      if (typeof z !== "number") {
        validStops = false
        break
      }
      rawStops.push({ zoom: z, value: normalized[i + 1] })
    }
    if (validStops && rawStops.length > 0) {
      const allStatic =
        rawStops.every((stop) => isStaticOutput(unwrapOutputLiteral(stop.value, fieldSpec), fieldSpec)) &&
        (zoomSpec.kind !== "step" ||
          isStaticOutput(unwrapOutputLiteral(zoomSpec.defaultValue, fieldSpec), fieldSpec))
      if (allStatic) {
        return {
          mode: "zoom",
          method: zoomSpec.method,
          colorSpace: zoomSpec.colorSpace,
          base: zoomSpec.base,
          bezier: zoomSpec.bezier,
          defaultValue:
            zoomSpec.kind === "step"
              ? unwrapOutputLiteral(zoomSpec.defaultValue, fieldSpec)
              : undefined,
          stops: rawStops.map((stop) => ({
            zoom: stop.zoom,
            value: unwrapOutputLiteral(stop.value, fieldSpec),
          })),
        }
      }

      const numericGrid = tryParseZoomPropertyNumericGrid(zoomSpec, rawStops, fieldSpec)
      if (numericGrid) return numericGrid

      const matrix = tryParseZoomPropertyMatrix(zoomSpec, rawStops, fieldSpec)
      if (matrix) return matrix

      if (zoomSpec.method !== "cubic-bezier") {
        return {
          mode: "zoom_property",
          variant: "per_zoom",
          zoomMethod: zoomSpec.method,
          zoomBase: zoomSpec.base,
          colorSpace: zoomSpec.colorSpace,
          property:
            rawStops.map((s) => extractFirstGetField(s.value)).find(Boolean) ?? "",
          propertyMethod: "linear",
          propertyBase: 1,
          zoomLevels: rawStops.map((s) => s.zoom),
          defaultZoomValue:
            zoomSpec.kind === "step"
              ? unwrapOutputLiteral(zoomSpec.defaultValue, fieldSpec)
              : undefined,
          propertyStops: [0, 50, 100],
          gridValues: [],
          matrixRows: [
            {
              keys: ["category"],
              values: rawStops.map(() => getExpressionDefaultValue(fieldSpec, fieldName)),
            },
          ],
          matrixFallback: rawStops.map(() => getExpressionDefaultValue(fieldSpec, fieldName)),
          perZoomStops: rawStops.map((stop) => ({
            zoom: stop.zoom,
            value: unwrapOutputLiteral(stop.value, fieldSpec),
          })),
        }
      }
    }
  }

  const propModel = parsePropertyExpression(normalized, fieldSpec)
  if (propModel) return propModel

  return { mode: "expression", raw: normalized }
}

function serializeMatch(
  property: string,
  rows: PropertyCategoryRow[],
  fallback: unknown,
  fieldSpec: StyleFieldSpec | undefined,
): unknown[] {
  const seen = new Set<string>()
  const safeRows: PropertyCategoryRow[] = []
  for (const row of rows) {
    const cleanKeys = row.keys.filter((k) => {
      const token = `${typeof k}:${String(k)}`
      if (seen.has(token)) return false
      seen.add(token)
      return true
    })
    if (cleanKeys.length > 0) {
      safeRows.push({ keys: cleanKeys, value: row.value })
    }
  }
  if (safeRows.length === 0) {
    safeRows.push({ keys: ["value"], value: fallback })
  }
  // MapLibre match labels must be uniformly strings or integer numbers.
  // Equality conditions preserve the sampled types for every other combination.
  const first = safeRows[0].keys[0]
  if (!safeRows.every(row => row.keys.every(key =>
    typeof key === typeof first && (typeof key === "string" || Number.isSafeInteger(key)),
  ))) {
    const args: unknown[] = ["case"]
    for (const row of safeRows) {
      const tests = row.keys.map(key => ["==", ["get", property], key])
      args.push(tests.length === 1 ? tests[0] : ["any", ...tests], wrapOutputValue(row.value, fieldSpec))
    }
    args.push(wrapOutputValue(fallback, fieldSpec))
    return args
  }
  const args: unknown[] = ["match", ["get", property]]
  for (const row of safeRows) {
    args.push(row.keys.length === 1 ? row.keys[0] : row.keys)
    args.push(wrapOutputValue(row.value, fieldSpec))
  }
  args.push(wrapOutputValue(fallback, fieldSpec))
  return args
}

function dedupeAndSortNumericStops<T extends { zoom?: number; input?: number }>(
  items: T[],
  key: "zoom" | "input",
): T[] {
  const sorted = [...items].sort((a, b) => (a[key] ?? 0) - (b[key] ?? 0))
  const result: T[] = []
  let last = -Infinity
  for (const item of sorted) {
    const val = Number.isFinite(item[key]) ? (item[key] as number) : 0
    const nextVal = val <= last ? (result.length === 0 ? val : last + 1) : val
    last = nextVal
    result.push({ ...item, [key]: nextVal })
  }
  return result
}

/**
 * Serialize a PropertyStyleModel back into a valid MapLibre property value / expression.
 */
export function serializePropertyStyle(model: PropertyStyleModel, fieldSpec: StyleFieldSpec | undefined): unknown {
  switch (model.mode) {
    case "fixed":
      return model.value

    case "zoom": {
      const sorted = dedupeAndSortNumericStops(model.stops, "zoom")
      const fallback = getExpressionDefaultValue(fieldSpec)
      if (model.method === "step") {
        const stops = sorted.length >= 1 ? sorted : [{ zoom: 6, value: fallback }]
        const defaultVal = wrapOutputValue(model.defaultValue ?? stops[0].value, fieldSpec)
        return [
          "step",
          ["zoom"],
          defaultVal,
          ...stops.flatMap((stop) => [stop.zoom, wrapOutputValue(stop.value, fieldSpec)]),
        ]
      }
      const stops =
        sorted.length >= 2
          ? sorted
          : [
              sorted[0] ?? { zoom: 6, value: fallback },
              { zoom: (sorted[0]?.zoom ?? 6) + 4, value: sorted[0]?.value ?? fallback },
            ]
      const op = fieldSpec?.type === "color" ? opFromColorSpace(model.colorSpace) : "interpolate"
      const curve =
        model.method === "linear"
          ? ["linear"]
          : model.method === "exponential"
            ? ["exponential", model.base || 1]
            : ["cubic-bezier", ...model.bezier]
      return [
        op,
        curve,
        ["zoom"],
        ...stops.flatMap((stop) => [stop.zoom, wrapOutputValue(stop.value, fieldSpec)]),
      ]
    }

    case "property": {
      const fallback = model.defaultValue ?? getExpressionDefaultValue(fieldSpec)
      const { property } = model
      switch (model.strategy) {
        case "match":
          return serializeMatch(property, model.categories, fallback, fieldSpec)
        case "interpolate": {
          const sorted = dedupeAndSortNumericStops(model.stops, "input")
          const stops =
            sorted.length >= 2
              ? sorted
              : [
                  sorted[0] ?? { input: 0, value: fallback },
                  { input: (sorted[0]?.input ?? 0) + 10, value: sorted[0]?.value ?? fallback },
                ]
          const op =
            fieldSpec?.type === "color" ? opFromColorSpace(model.colorSpace) : "interpolate"
          const curve =
            model.interpolation === "exponential" ? ["exponential", model.base || 1] : ["linear"]
          return [
            op,
            curve,
            ["get", property],
            ...stops.flatMap((stop) => [stop.input, wrapOutputValue(stop.value, fieldSpec)]),
          ]
        }
        case "step": {
          const sorted = dedupeAndSortNumericStops(model.stops, "input")
          const stops = sorted.length >= 1 ? sorted : [{ input: 10, value: fallback }]
          return [
            "step",
            ["get", property],
            wrapOutputValue(fallback, fieldSpec),
            ...stops.flatMap((stop) => [stop.input, wrapOutputValue(stop.value, fieldSpec)]),
          ]
        }
        case "identity":
          if (model.defaultValue !== undefined) {
            return [model.identityOperator ?? "coalesce", ["get", property], wrapOutputValue(model.defaultValue, fieldSpec)]
          }
          return model.identityOperator ? [model.identityOperator, ["get", property]] : ["get", property]
        case "case": {
          const rules =
            model.cases.length > 0
              ? model.cases
              : [{ condition: ["==", ["get", property], ""], value: fallback }]
          return [
            "case",
            ...rules.flatMap((rule) => [rule.condition, wrapOutputValue(rule.value, fieldSpec)]),
            wrapOutputValue(fallback, fieldSpec),
          ]
        }
        default: {
          const _exhaustive: never = model.strategy
          throw new Error(`Unsupported property strategy: ${String(_exhaustive)}`)
        }
      }
    }

    case "zoom_property": {
      const fallback = getExpressionDefaultValue(fieldSpec)
      if (model.variant === "numeric_grid") {
        const { property } = model
        const sortedZooms = dedupeAndSortNumericStops(
          model.zoomLevels.map((zoom, zIdx) => ({ zoom, zIdx })),
          "zoom",
        )
        const sortedProps = dedupeAndSortNumericStops(
          model.propertyStops.map((input, pIdx) => ({ input, pIdx })),
          "input",
        )
        const usedZooms =
          model.zoomMethod === "step"
            ? sortedZooms.length >= 1
              ? sortedZooms
              : [{ zoom: 0, zIdx: 0 }]
            : sortedZooms.length >= 2
              ? sortedZooms
              : [
                  sortedZooms[0] ?? { zoom: 0, zIdx: 0 },
                  { zoom: (sortedZooms[0]?.zoom ?? 0) + 11, zIdx: sortedZooms[0]?.zIdx ?? 0 },
                ]
        const usedProps =
          sortedProps.length >= 2
            ? sortedProps
            : [
                sortedProps[0] ?? { input: 0, pIdx: 0 },
                { input: (sortedProps[0]?.input ?? 0) + 50, pIdx: sortedProps[0]?.pIdx ?? 0 },
              ]
        const innerOp =
          fieldSpec?.type === "color" ? opFromColorSpace(model.colorSpace) : "interpolate"
        const innerCurve =
          model.propertyMethod === "exponential"
            ? ["exponential", model.propertyBase || 1]
            : ["linear"]

        const buildInnerForRow = (zIdx: number) => {
          const row = model.gridValues[zIdx] ?? []
          if (model.propertyMethod === "step") {
            const firstOut = wrapOutputValue(row[usedProps[0].pIdx] ?? fallback, fieldSpec)
            return [
              "step",
              ["get", property],
              firstOut,
              ...usedProps
                .slice(1)
                .flatMap(({ input, pIdx }) => [
                  input,
                  wrapOutputValue(row[pIdx] ?? fallback, fieldSpec),
                ]),
            ]
          }
          return [
            innerOp,
            innerCurve,
            ["get", property],
            ...usedProps.flatMap(({ input, pIdx }) => [
              input,
              wrapOutputValue(row[pIdx] ?? fallback, fieldSpec),
            ]),
          ]
        }

        if (model.zoomMethod === "step") {
          return [
            "step",
            ["zoom"],
            buildInnerForRow(usedZooms[0].zIdx),
            ...usedZooms.flatMap(({ zoom, zIdx }) => [zoom, buildInnerForRow(zIdx)]),
          ]
        }
        const outerOp =
          fieldSpec?.type === "color" ? opFromColorSpace(model.colorSpace) : "interpolate"
        const outerCurve =
          model.zoomMethod === "exponential" ? ["exponential", model.zoomBase || 1] : ["linear"]
        return [
          outerOp,
          outerCurve,
          ["zoom"],
          ...usedZooms.flatMap(({ zoom, zIdx }) => [zoom, buildInnerForRow(zIdx)]),
        ]
      }

      if (model.variant === "per_zoom") {
        const sorted = dedupeAndSortNumericStops(model.perZoomStops, "zoom")
        if (model.zoomMethod === "step") {
          const stops = sorted.length >= 1 ? sorted : [{ zoom: 6, value: fallback }]
          return [
            "step",
            ["zoom"],
            wrapOutputValue(model.defaultZoomValue ?? stops[0].value, fieldSpec),
            ...stops.flatMap((stop) => [stop.zoom, wrapOutputValue(stop.value, fieldSpec)]),
          ]
        }
        const stops =
          sorted.length >= 2
            ? sorted
            : [
                sorted[0] ?? { zoom: 6, value: fallback },
                { zoom: (sorted[0]?.zoom ?? 6) + 4, value: sorted[0]?.value ?? fallback },
              ]
        const op =
          fieldSpec?.type === "color" ? opFromColorSpace(model.colorSpace) : "interpolate"
        const curve =
          model.zoomMethod === "exponential" ? ["exponential", model.zoomBase || 1] : ["linear"]
        return [
          op,
          curve,
          ["zoom"],
          ...stops.flatMap((stop) => [stop.zoom, wrapOutputValue(stop.value, fieldSpec)]),
        ]
      }

      // Matrix variant: transpose columns into per-zoom match expressions (outer zoom, inner property).
      const levels = dedupeAndSortNumericStops(
        model.zoomLevels.map((zoom, idx) => ({ zoom, idx })),
        "zoom",
      )
      const { property } = model
      const buildMatchForCol = (colIdx: number) =>
        serializeMatch(
          property,
          model.matrixRows.map((row) => ({
            keys: row.keys,
            value: row.values[colIdx] ?? fallback,
          })),
          model.matrixFallback[colIdx] ?? fallback,
          fieldSpec,
        )

      if (model.zoomMethod === "step") {
        const usedLevels = levels.length >= 1 ? levels : [{ zoom: 6, idx: 0 }]
        const defaultBranch =
          model.defaultZoomValue !== undefined
            ? wrapOutputValue(model.defaultZoomValue, fieldSpec)
            : buildMatchForCol(usedLevels[0].idx)
        return [
          "step",
          ["zoom"],
          defaultBranch,
          ...usedLevels.flatMap(({ zoom, idx }) => [zoom, buildMatchForCol(idx)]),
        ]
      }

      const usedLevels =
        levels.length >= 2
          ? levels
          : [
              levels[0] ?? { zoom: 6, idx: 0 },
              { zoom: (levels[0]?.zoom ?? 6) + 6, idx: levels[0]?.idx ?? 0 },
            ]
      const op =
        fieldSpec?.type === "color" ? opFromColorSpace(model.colorSpace) : "interpolate"
      const curve =
        model.zoomMethod === "exponential" ? ["exponential", model.zoomBase || 1] : ["linear"]
      return [
        op,
        curve,
        ["zoom"],
        ...usedLevels.flatMap(({ zoom, idx }) => [zoom, buildMatchForCol(idx)]),
      ]
    }

    case "line_gradient": {
      const sorted = [...model.stops]
        .sort((a, b) => a.progress - b.progress)
        .map((s) => ({
          progress: Math.min(1, Math.max(0, s.progress)),
          color: s.color || "#000000",
        }))
      const used =
        sorted.length >= 2
          ? sorted
          : [
              { progress: 0, color: sorted[0]?.color ?? "#2563eb" },
              { progress: 1, color: sorted[0]?.color ?? "#22c55e" },
            ]
      // Ensure strictly ascending progress values.
      for (let i = 1; i < used.length; i++) {
        if (used[i].progress <= used[i - 1].progress) {
          used[i].progress = Math.min(1, used[i - 1].progress + 0.01)
        }
      }
      return [
        opFromColorSpace(model.colorSpace),
        ["linear"],
        ["line-progress"],
        ...used.flatMap((stop) => [stop.progress, stop.color]),
      ]
    }

    case "expression":
      return model.raw
    default: {
      const _exhaustive: never = model
      throw new Error(`Unsupported property style mode: ${String(_exhaustive)}`)
    }
  }
}

export type DefaultModelOptions = {
  fieldName?: string
  defaultProperty?: string
  defaultPropertyType?: "string" | "number" | "boolean" | "unknown"
  preferNumericGrid?: boolean
  sampleValues?: Array<string | number | boolean>
}

export function createDefaultNumericGrid(
  fieldSpec: StyleFieldSpec | undefined,
  fieldName?: string,
  baseVal?: unknown,
): { zoomLevels: number[]; propertyStops: number[]; gridValues: unknown[][] } {
  const zoomLevels = [0, 11, 22]
  const propertyStops = [0, 50, 100]
  if (fieldSpec?.type === "color") {
    return {
      zoomLevels,
      propertyStops,
      gridValues: [
        ["#FDE68A", "#F472B6", "#6D28D9"],
        ["#FDBA74", "#E879F9", "#5B21B6"],
        ["#FB923C", "#C026D3", "#4C1D95"],
      ],
    }
  }
  const fallback =
    typeof baseVal === "number"
      ? baseVal
      : Number(getExpressionDefaultValue(fieldSpec, fieldName)) || 1
  if (fieldSpec?.type === "number") {
    const max = typeof fieldSpec?.maximum === "number" ? fieldSpec.maximum : fallback * 4
    const clampVal = (v: number) => {
      const clamped =
        typeof fieldSpec?.maximum === "number" ? Math.min(fieldSpec.maximum, v) : v
      const minClamped =
        typeof fieldSpec?.minimum === "number" ? Math.max(fieldSpec.minimum, clamped) : clamped
      return Math.round(minClamped * 100) / 100
    }
    return {
      zoomLevels,
      propertyStops,
      gridValues: [
        [clampVal(fallback * 0.5), clampVal(fallback), clampVal(Math.min(max, fallback * 2))],
        [clampVal(fallback), clampVal(Math.min(max, fallback * 1.5)), clampVal(Math.min(max, fallback * 3))],
        [clampVal(Math.min(max, fallback * 1.5)), clampVal(Math.min(max, fallback * 2.5)), clampVal(Math.min(max, fallback * 4))],
      ],
    }
  }
  const safeVal = baseVal ?? getExpressionDefaultValue(fieldSpec, fieldName)
  return {
    zoomLevels,
    propertyStops,
    gridValues: zoomLevels.map(() => propertyStops.map(() => safeVal)),
  }
}

/**
 * Create a spec-valid initial model when switching to a target style mode,
 * preserving existing stops/categories/values where meaningful.
 */
export function createDefaultModelForMode(
  targetMode: StyleModeId,
  currentValue: unknown,
  fieldSpec: StyleFieldSpec | undefined,
  options: DefaultModelOptions = {},
): PropertyStyleModel {
  const supported = getSupportedStyleModes(fieldSpec, options.fieldName)
  const parsedCurrent = parsePropertyStyle(currentValue, fieldSpec, options.fieldName)
  const baseVal =
    parsedCurrent.mode === "fixed"
      ? (parsedCurrent.value ?? getExpressionDefaultValue(fieldSpec, options.fieldName))
      : getExpressionDefaultValue(fieldSpec, options.fieldName)

  const pickedProperty = options.defaultProperty || "class"
  const sampleKeys = (options.sampleValues ?? []).slice(0, 3)

  switch (targetMode) {
    case "fixed":
      return {
        mode: "fixed",
        value: collapseToFixedValue(currentValue, fieldSpec),
      }

    case "zoom": {
      if (parsedCurrent.mode === "zoom") return parsedCurrent
      if (parsedCurrent.mode === "zoom_property" && parsedCurrent.variant === "per_zoom") {
        return {
          mode: "zoom",
          method: parsedCurrent.zoomMethod,
          colorSpace: parsedCurrent.colorSpace,
          base: parsedCurrent.zoomBase,
          bezier: [0, 0, 1, 1],
          defaultValue: baseVal,
          stops: parsedCurrent.perZoomStops.map((s) => ({
            zoom: s.zoom,
            value: isStaticOutput(s.value, fieldSpec) ? s.value : baseVal,
          })),
        }
      }
      const method: ZoomMethod = supported.interpolated ? "linear" : "step"
      return {
        mode: "zoom",
        method,
        colorSpace: "rgb",
        base: 1,
        bezier: [0, 0, 1, 1],
        defaultValue: baseVal,
        stops:
          method === "step"
            ? [
                { zoom: 6, value: baseVal },
                { zoom: 12, value: baseVal },
              ]
            : [
                { zoom: 6, value: baseVal },
                { zoom: 14, value: baseVal },
              ],
      }
    }

    case "property": {
      if (parsedCurrent.mode === "property") return parsedCurrent
      const categories: PropertyCategoryRow[] =
        sampleKeys.length > 0
          ? sampleKeys.map((k) => ({ keys: [k], value: baseVal }))
          : [{ keys: ["primary"], value: baseVal }]
      return {
        mode: "property",
        strategy: "match",
        property: pickedProperty,
        interpolation: "linear",
        base: 1,
        colorSpace: "rgb",
        categories,
        stops: [
          { input: 0, value: baseVal },
          { input: 100, value: baseVal },
        ],
        cases: [{ condition: ["==", ["get", pickedProperty], sampleKeys[0] ?? ""], value: baseVal }],
        defaultValue: baseVal,
      }
    }

    case "zoom_property": {
      if (parsedCurrent.mode === "zoom_property") return parsedCurrent
      const zoomMethod = supported.interpolated ? "linear" : "step"
      const useNumericGrid =
        supported.interpolated &&
        (options.preferNumericGrid || options.defaultPropertyType === "number") &&
        (fieldSpec?.type === "color" || fieldSpec?.type === "number")

      if (useNumericGrid) {
        const grid = createDefaultNumericGrid(fieldSpec, options.fieldName, baseVal)
        return {
          mode: "zoom_property",
          variant: "numeric_grid",
          zoomMethod,
          zoomBase: 1,
          colorSpace: "rgb",
          property: pickedProperty,
          propertyMethod: "linear",
          propertyBase: 1,
          zoomLevels: grid.zoomLevels,
          defaultZoomValue: undefined,
          propertyStops: grid.propertyStops,
          gridValues: grid.gridValues,
          matrixRows: [
            {
              keys: [sampleKeys[0] ?? "primary"],
              values: grid.zoomLevels.map(() => baseVal),
            },
          ],
          matrixFallback: grid.zoomLevels.map(() => baseVal),
          perZoomStops: grid.zoomLevels.map((zoom) => ({ zoom, value: baseVal })),
        }
      }

      let zoomLevels = [6, 12]
      let property = pickedProperty
      let categories: PropertyCategoryRow[] =
        sampleKeys.length > 0
          ? sampleKeys.map((k) => ({ keys: [k], value: baseVal }))
          : [{ keys: ["primary"], value: baseVal }]
      let fallbackVal = baseVal

      if (parsedCurrent.mode === "zoom" && parsedCurrent.stops.length > 0) {
        zoomLevels = parsedCurrent.stops.map((s) => s.zoom)
      } else if (parsedCurrent.mode === "property") {
        property = parsedCurrent.property || pickedProperty
        fallbackVal = parsedCurrent.defaultValue ?? baseVal
        if (parsedCurrent.strategy === "match" && parsedCurrent.categories.length > 0) {
          categories = parsedCurrent.categories
        }
      }

      const matrixRows: ZoomPropertyMatrixRow[] = categories.map((cat) => ({
        keys: [...cat.keys],
        values: zoomLevels.map((_, colIdx) =>
          parsedCurrent.mode === "zoom"
            ? (parsedCurrent.stops[colIdx]?.value ?? baseVal)
            : cat.value,
        ),
      }))
      const matrixFallback = zoomLevels.map((_, colIdx) =>
        parsedCurrent.mode === "zoom"
          ? (parsedCurrent.stops[colIdx]?.value ?? baseVal)
          : fallbackVal,
      )

      const fallbackGrid = createDefaultNumericGrid(fieldSpec, options.fieldName, baseVal)
      return {
        mode: "zoom_property",
        variant: "matrix",
        zoomMethod,
        zoomBase: 1,
        colorSpace: "rgb",
        property,
        propertyMethod: "linear",
        propertyBase: 1,
        zoomLevels,
        defaultZoomValue: undefined,
        propertyStops: fallbackGrid.propertyStops,
        gridValues: fallbackGrid.gridValues,
        matrixRows,
        matrixFallback,
        perZoomStops: zoomLevels.map((zoom, idx) => ({
          zoom,
          value: matrixFallback[idx] ?? baseVal,
        })),
      }
    }

    case "line_gradient": {
      if (parsedCurrent.mode === "line_gradient") return parsedCurrent
      return {
        mode: "line_gradient",
        colorSpace: "rgb",
        stops: [
          { progress: 0, color: typeof baseVal === "string" ? baseVal : "#2563eb" },
          { progress: 1, color: "#16a34a" },
        ],
      }
    }

    case "expression": {
      if (currentValue !== undefined && isExpression(currentValue)) {
        return { mode: "expression", raw: currentValue }
      }
      if (currentValue === undefined && fieldSpec && isExpression(fieldSpec.default)) {
        return { mode: "expression", raw: fieldSpec.default }
      }
      if (isLegacyStyleFunction(currentValue)) {
        try {
          return {
            mode: "expression",
            raw: styleFunction.convertFunction(
              currentValue as Parameters<typeof styleFunction.convertFunction>[0],
              fieldSpec as Parameters<typeof styleFunction.convertFunction>[1],
            ),
          }
        } catch {
          return { mode: "expression", raw: currentValue }
        }
      }
      if (fieldSpec?.tokens && typeof currentValue === "string") {
        const converted = convertTokenString(currentValue)
        return {
          mode: "expression",
          raw: Array.isArray(converted) ? converted : ["literal", converted],
        }
      }
      return {
        mode: "expression",
        raw: ["literal", currentValue ?? getExpressionDefaultValue(fieldSpec, options.fieldName)],
      }
    }
    default: {
      const _exhaustive: never = targetMode
      throw new Error(`Unsupported target property mode: ${String(_exhaustive)}`)
    }
  }
}

/**
 * Collapse any dynamic styling value back to a clean fixed value, sampling at `currentZoom`
 * when an expression can be evaluated at the active zoom level.
 */
export function collapseToFixedValue(
  value: unknown,
  fieldSpec: StyleFieldSpec | undefined,
  currentZoom?: number,
): unknown {
  if (value === undefined) return undefined
  if (!isExpression(value) && !isLegacyStyleFunction(value)) return value

  if (
    Array.isArray(value) &&
    value.length === 2 &&
    value[0] === "literal" &&
    !isTokenStringLiteral(value, fieldSpec)
  ) {
    return value[1]
  }
  if (Array.isArray(value) && value.length === 2 && value[0] === "get") {
    return findDefaultFromSpec(fieldSpec ?? {})
  }

  // Try evaluating zoom-only expressions at currentZoom for seamless visual continuity.
  if (typeof currentZoom === "number" && isExpression(value)) {
    try {
      const compiled = createPropertyExpression(
        value,
        "property",
        fieldSpec as Parameters<typeof createPropertyExpression>[2],
      )
      if (compiled.result === "success" && compiled.value.kind === "camera") {
        const evaluated = compiled.value.evaluate(
          { zoom: currentZoom },
          { type: "LineString", properties: {} } as unknown as NonNullable<
            Parameters<typeof compiled.value.evaluate>[1]
          >,
        )
        if (evaluated !== undefined && evaluated !== null) {
          if (fieldSpec?.type === "color" && typeof evaluated?.toString === "function") {
            return evaluated.toString()
          }
          if (typeof evaluated === "number" || typeof evaluated === "string" || typeof evaluated === "boolean") {
            return evaluated
          }
        }
      }
    } catch {
      // Fall back to structural extraction below.
    }
  }

  const parsed = parsePropertyStyle(value, fieldSpec)
  if (parsed.mode === "zoom" && parsed.stops.length > 0) {
    return parsed.stops[0].value
  }
  if (parsed.mode === "property") {
    return parsed.defaultValue ?? parsed.categories[0]?.value ?? parsed.stops[0]?.value
  }
  if (parsed.mode === "zoom_property") {
    if (parsed.variant === "numeric_grid") {
      return parsed.gridValues[0]?.[0]
    }
    return parsed.matrixFallback[0] ?? parsed.matrixRows[0]?.values[0]
  }
  if (parsed.mode === "line_gradient" && parsed.stops.length > 0) {
    return parsed.stops[0].color
  }
  return findDefaultFromSpec(fieldSpec ?? {})
}

export function validateStyleModel(
  model: PropertyStyleModel,
  fieldSpec: StyleFieldSpec | undefined,
  fieldName: string,
  fieldType: string,
): string[] {
  const needsField = (model.mode === "property" && model.strategy !== "case") ||
    (model.mode === "zoom_property" && model.variant !== "per_zoom")
  if (needsField && !model.property.trim()) return ["A property name is required."]
  return validateSpecValue(serializePropertyStyle(model, fieldSpec), fieldSpec, fieldName, fieldType)
}
