import type { StyleFieldSpec } from "../../style-spec-types"

const FIELD_STEP_OVERRIDES: Partial<Record<string, number>> = {
  "text-letter-spacing": 0.05,
  "text-line-height": 0.1,
  "text-radial-offset": 0.1,
  "icon-size": 0.1,
  "circle-blur": 0.1,
  "line-round-limit": 0.1,
  "heatmap-weight": 0.1,
  "heatmap-intensity": 0.1,
  exaggeration: 0.1,
  "line-width": 0.5,
  "line-blur": 0.5,
  "line-gap-width": 0.5,
  "line-offset": 0.5,
  "circle-stroke-width": 0.5,
  "text-halo-width": 0.5,
  "text-halo-blur": 0.5,
  "icon-halo-width": 0.5,
  "icon-halo-blur": 0.5,
  "symbol-spacing": 10,
  zoom: 0.5,
  minzoom: 0.5,
  maxzoom: 0.5,
}

/**
 * Derive an ergonomic stepper increment from a MapLibre style-spec field
 * definition (units, numeric range, and property semantics).
 */
export function getNumberStep(fieldSpec?: Pick<StyleFieldSpec, "minimum" | "maximum" | "units" | "default">, fieldName?: string): number {
  if (fieldName && FIELD_STEP_OVERRIDES[fieldName] !== undefined) {
    return FIELD_STEP_OVERRIDES[fieldName]
  }
  if (!fieldSpec) return 1

  const { minimum, maximum, units } = fieldSpec

  if (units === "milliseconds") return 50
  if (units === "degrees" || units === "meters") return 1
  if (units === "ems") {
    return typeof fieldSpec.default === "number" && fieldSpec.default >= 5 ? 1 : 0.1
  }
  if (units && units.startsWith("factor")) return 0.1
  if (units === "pixels") {
    return typeof fieldSpec.default === "number" && fieldSpec.default >= 100 ? 10 : 1
  }

  if (minimum !== undefined && maximum !== undefined && maximum - minimum <= 2) {
    return 0.05
  }

  return 1
}

export function getNumberUnit(fieldSpec?: Pick<StyleFieldSpec, "units">): string | undefined {
  switch (fieldSpec?.units) {
    case "pixels":
      return "px"
    case "degrees":
      return "°"
    case "milliseconds":
      return "ms"
    case "meters":
      return "m"
    case "ems":
      return "em"
    default:
      return undefined
  }
}
