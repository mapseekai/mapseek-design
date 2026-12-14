import type { StyleSpecification } from "maplibre-gl"
import type { StyleFieldSpec } from "./style-spec-types"
import { validate } from "@maplibre/maplibre-gl-style-spec"
import latest from "./style-spec.js"

export function validateSpecValue(
  value: unknown,
  spec: StyleFieldSpec | undefined,
  propertyKey = "value",
  propertyType = "",
  style: Partial<StyleSpecification> = { version: 8, sources: {}, layers: [] },
): string[] {
  if (value === undefined && !spec?.required) return []
  try {
    const options = {
      key: propertyKey,
      value,
      valueSpec: spec as Parameters<typeof validate>[0]["valueSpec"],
      styleSpec: latest,
      style: style as Parameters<typeof validate>[0]["style"],
      expressionContext: spec?.type === "filter" ? "filter" : "property",
      propertyKey,
      propertyType,
    } as Parameters<typeof validate>[0]
    return validate(options).map((error) => error.message)
  } catch (error) {
    return [String(error)]
  }
}
