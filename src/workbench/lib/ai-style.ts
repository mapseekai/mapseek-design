import { applyStyleTransaction, type StyleDocument } from "maplibre-style-tools/core"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import i18n from "../i18n"
import type { StyleSpecificationWithId } from "./definitions"

// Same transaction engine as map-design-next's application/draft-service.ts.
// Source credentials and resource URLs stay in the editor, outside model context.
export const AI_STYLE_OPERATIONS = [
  "setLayerProperties",
  "setLayerFilter",
  "addLayerFromSource",
  "addLayerDefinition",
  "duplicateLayer",
  "moveLayer",
  "reorderLayers",
  "removeLayer",
  "setStyleRootProperties",
] as const

export function applyAIStyle(style: StyleSpecificationWithId, transaction: unknown) {
  const value = record(transaction)
  if (!Array.isArray(value.operations) || !value.operations.length || value.operations.length > 100)
    throw new Error(i18n.t("AI_INVALID_TRANSACTION: Each change requires 1–100 operations"))
  let appearanceOnly = true
  for (const raw of value.operations) {
    const op = record(raw)
    if (op.op !== "setLayerProperties" ||
        Object.keys(op).some(key => !["op", "layerId", "paint", "layout"].includes(key)))
      appearanceOnly = false
    if (!AI_STYLE_OPERATIONS.includes(op.op as never))
      throw new Error(i18n.t("AI_UNSUPPORTED_OPERATION: Manage data sources in the Sources panel"))
    if (
      op.op === "setStyleRootProperties" &&
      Object.keys(record(op.properties)).some(
        (key) => !["light", "sky", "terrain", "projection", "transition"].includes(key),
      )
    )
      throw new Error(i18n.t("AI_PROTECTED_PROPERTY: Cannot modify data URLs, metadata, or map ID"))
  }
  // Validation is mandatory even if a model supplies validate:false.
  const result = applyStyleTransaction(
    style as unknown as StyleDocument,
    { ...value, validate: true },
    {
      maxOperations: 100,
      maxStyleBytes: 4 * 1024 * 1024,
      maxDiffBytes: 256 * 1024,
    },
  )
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`)
  const next = result.style as unknown as StyleSpecificationWithId
  const errors = validateStyleMin(next)
  if (errors.length)
    throw new Error(
      `AI_STYLE_INVALID: ${errors
        .slice(0, 3)
        .map((e) => e.message)
        .join("; ")}`,
    )
  return { style: next, appearanceOnly, changedLayers: result.changedLayers, changed: result.diff.length > 0 }
}

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(i18n.t("AI_INVALID_INPUT: Expected a JSON object"))
  return value as Record<string, unknown>
}

// Adapted from map-design-next's map-layer-read.ts: discover IDs before edits,
// page large maps, and expose only styling fields (never source URLs or metadata).
export function searchAILayers(style: StyleSpecificationWithId, input: Record<string, unknown>) {
  const { query = "", offset = 0, limit = 20, layerIds } = input
  if (
    typeof query !== "string" ||
    query.length > 256 ||
    !Number.isInteger(offset) ||
    Number(offset) < 0 ||
    !Number.isInteger(limit) ||
    Number(limit) < 1 ||
    Number(limit) > 50 ||
    (layerIds !== undefined &&
      (!Array.isArray(layerIds) ||
        layerIds.length > 50 ||
        layerIds.some((id) => typeof id !== "string")))
  )
    throw new Error(i18n.t("AI_INVALID_INPUT: Invalid layer search parameters"))
  const matched = style.layers.filter(
    (layer) =>
      (!layerIds || (layerIds as string[]).includes(layer.id)) &&
      [
        layer.id,
        "source" in layer ? layer.source : "",
        "source-layer" in layer ? layer["source-layer"] : "",
      ].some((value) => value?.toLocaleLowerCase().includes(query.toLocaleLowerCase())),
  )
  const layers = matched.slice(Number(offset), Number(offset) + Number(limit)).map((layer) => {
    const { id, type, paint, layout, minzoom, maxzoom } = layer
    return {
      id,
      type,
      paint,
      layout,
      minzoom,
      maxzoom,
      ...("source" in layer ? { source: layer.source } : {}),
      ...("source-layer" in layer ? { "source-layer": layer["source-layer"] } : {}),
      ...("filter" in layer ? { filter: layer.filter } : {}),
    }
  })
  const nextOffset = Number(offset) + layers.length
  return { layers, total: matched.length, ...(nextOffset < matched.length ? { nextOffset } : {}) }
}

export function boundedAIResult(value: unknown): string {
  const json = JSON.stringify(value)
  if (new TextEncoder().encode(json).length > 24 * 1024)
    throw new Error(i18n.t("AI_RESULT_TOO_LARGE: Narrow the query, reduce limit, or filter by layerIds"))
  return json
}
