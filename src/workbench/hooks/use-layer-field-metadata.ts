import { useMemo } from "react"
import type { LayerSpecification } from "maplibre-gl"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

export type LayerFieldInferredType = "string" | "number" | "boolean" | "unknown"

export type LayerFieldMetadata = {
  name: string
  sampleValues: Array<string | number | boolean>
  inferredType: LayerFieldInferredType
}

function coerceSampleValue(raw: string): string | number | boolean {
  if (raw === "true") return true
  if (raw === "false") return false
  if (raw.trim() !== "" && Number.isFinite(Number(raw))) return Number(raw)
  return raw
}

function inferType(samples: Array<string | number | boolean>): LayerFieldInferredType {
  if (samples.length === 0) return "unknown"
  const types = new Set(samples.map((v) => typeof v))
  if (types.size === 1) {
    const only = [...types][0]
    if (only === "string" || only === "number" || only === "boolean") return only
  }
  return "unknown"
}

/**
 * Pure extractor for layer attribute field metadata (name, sample values, inferred type)
 * derived from source schema, inspected vector tile attributes, and GeoJSON features.
 */
export function extractLayerFieldMetadata(
  layer: LayerSpecification,
  source: any,
  vectorLayerProps?: Record<string, Record<string, unknown>>,
): LayerFieldMetadata[] {
  const sourceLayer = "source-layer" in layer ? layer["source-layer"] : undefined
  const sampleMap = new Map<string, Set<string | number | boolean>>()

  const addField = (name: string) => {
    if (!sampleMap.has(name)) sampleMap.set(name, new Set())
  }
  const addSample = (name: string, val: unknown) => {
    addField(name)
    if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
      sampleMap.get(name)!.add(val)
    }
  }

  for (const fieldName of source?.fields?.[sourceLayer ?? ""] ?? []) {
    addField(fieldName)
  }

  if (vectorLayerProps) {
    for (const [fieldName, valuesObj] of Object.entries(vectorLayerProps)) {
      addField(fieldName)
      if (valuesObj && typeof valuesObj === "object") {
        for (const rawKey of Object.keys(valuesObj)) {
          addSample(fieldName, coerceSampleValue(rawKey))
        }
      }
    }
  }

  if (source?.type === "geojson" && typeof source.data === "object" && source.data !== null) {
    const data = source.data
    const features =
      data.type === "FeatureCollection"
        ? (data.features ?? [])
        : data.type === "Feature"
          ? [data]
          : []
    for (const feature of features) {
      for (const [name, val] of Object.entries(feature?.properties ?? {})) {
        addSample(name, val)
      }
    }
  }

  return [...sampleMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, values]) => {
      const sampleValues = [...values].slice(0, 24)
      return {
        name,
        sampleValues,
        inferredType: inferType(sampleValues),
      }
    })
}

export function useLayerFieldMetadata(layer: LayerSpecification): LayerFieldMetadata[] {
  const sourceId = "source" in layer ? layer.source : undefined
  const sourceLayer = "source-layer" in layer ? layer["source-layer"] : undefined
  const source = useEditorUiStore((state) => (sourceId ? state.sources[sourceId] : undefined))
  const vectorLayerProps = useEditorUiStore(
    (state) => state.vectorLayers[JSON.stringify([sourceId, sourceLayer])],
  )

  return useMemo(
    () => extractLayerFieldMetadata(layer, source, vectorLayerProps),
    [layer, source, vectorLayerProps],
  )
}
