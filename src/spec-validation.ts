import { validate } from "@maplibre/maplibre-gl-style-spec"
import latest from "./style-spec.js"

export function validateSpecValue(
  value: unknown,
  spec: any,
  propertyKey = "value",
  propertyType = "",
  style: any = { version: 8, sources: {}, layers: [] },
): string[] {
  if (value === undefined && !spec?.required) return []
  try {
    return validate({
      key: propertyKey,
      value,
      valueSpec: spec,
      styleSpec: latest,
      style,
      expressionContext: spec?.type === "filter" ? "filter" : "property",
      propertyKey,
      propertyType,
    } as any).map((error) => error.message)
  } catch (error) {
    return [String(error)]
  }
}
