import type { StyleFieldSpec } from "./style-spec-types"

/** Seed an explicit value when switching editing modes; this is not an inherited default. */
export function findDefaultFromSpec(spec: StyleFieldSpec): unknown {
  if (spec.default !== undefined) return spec.default
  switch (spec.type) {
    case "enum":
      return Object.keys(spec.values ?? {})[0]
    case "color":
      return "#000000"
    case "boolean":
      return false
    case "number":
      return spec.minimum ?? 0
    case "array":
      return spec.length
        ? Array.from({ length: spec.length }, () => (spec.value === "number" ? 0 : ""))
        : []
    case "numberArray":
      return [0]
    case "colorArray":
      return ["#000000"]
    case "padding":
      return 0
    case "variableAnchorOffsetCollection":
      return ["center", [0, 0]]
    case "projectionDefinition":
      return "mercator"
    default:
      return ""
  }
}

/** Preserve legacy token substitution when entering expression mode. */
export function convertTokenString(value: string): string | unknown[] {
  const parts = value.split(/({[^{}]+})/g).filter(Boolean)
  if (!parts.some((part) => part.startsWith("{") && part.endsWith("}"))) return value
  return [
    "concat",
    ...parts.map((part) =>
      part.startsWith("{") && part.endsWith("}")
        ? [
            "case",
            ["has", part.slice(1, -1)],
            [
              "case",
              ["==", ["get", part.slice(1, -1)], null],
              "null",
              ["to-string", ["get", part.slice(1, -1)]],
            ],
            "",
          ]
        : part,
    ),
  ]
}
