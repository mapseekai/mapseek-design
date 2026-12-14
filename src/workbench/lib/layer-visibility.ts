import type { ExpressionSpecification, VisibilitySpecification } from "maplibre-gl"

export function isVisibilityOverride(value: unknown): value is [string, boolean, unknown, string] {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value[0] === "case" &&
    value[1] === false &&
    value[3] === "none"
  )
}
export function isLayerHidden(value: unknown): boolean {
  return value === "none" || isVisibilityOverride(value)
}
export function toggleVisibility(value: unknown): VisibilitySpecification | undefined {
  if (isVisibilityOverride(value)) return value[2] as VisibilitySpecification | undefined
  if (Array.isArray(value))
    return ["case", false, value, "none"] as unknown as ExpressionSpecification
  return value === "none" ? "visible" : "none"
}
