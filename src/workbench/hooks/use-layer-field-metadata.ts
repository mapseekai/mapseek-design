import type { LayerSpecification } from "maplibre-gl"
import { FIELD_SAMPLE_LIMIT, vectorLayerKey, type VectorLayerProperties } from "../lib/layer-fields"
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
  layer: LayerSpecification | undefined,
  source?: { type?: string; data?: unknown; fields?: Record<string, string[]> } | null,
  vectorLayerProps?: VectorLayerProperties,
): LayerFieldMetadata[] {
  const sourceLayer = layer && "source-layer" in layer ? layer["source-layer"] : undefined
  const sampleMap = new Map<string, Set<string | number | boolean>>()

  const addField = (name: string) => {
    let set = sampleMap.get(name)
    if (!set) {
      set = new Set()
      sampleMap.set(name, set)
    }
    return set
  }
  const addSample = (name: string, val: unknown) => {
    const samples = addField(name)
    if (
      samples.size < FIELD_SAMPLE_LIMIT &&
      (typeof val === "string" || typeof val === "number" || typeof val === "boolean")
    ) {
      samples.add(val)
    }
  }

  const schemaFields = source?.fields?.[sourceLayer ?? ""]
  if (Array.isArray(schemaFields)) {
    for (const name of schemaFields) addField(name)
  }

  if (vectorLayerProps) {
    for (const [fieldName, valuesObj] of Object.entries(vectorLayerProps)) {
      const samples = addField(fieldName)
      if (valuesObj && typeof valuesObj === "object") {
        for (const rawKey of Object.keys(valuesObj)) {
          if (samples.size >= FIELD_SAMPLE_LIMIT) break
          addSample(fieldName, coerceSampleValue(rawKey))
        }
      }
    }
  }

  if (source?.type === "geojson" && typeof source.data === "object" && source.data !== null) {
    const data = source.data as { type?: unknown; features?: unknown[] }
    const features =
      data.type === "FeatureCollection" && Array.isArray(data.features)
        ? data.features
        : data.type === "Feature"
          ? [data]
          : []
    for (const feature of features) {
      const featureObj = feature as { properties?: Record<string, unknown> } | null | undefined
      for (const [name, val] of Object.entries(featureObj?.properties ?? {})) {
        addSample(name, val)
      }
    }
  }

  return [...sampleMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, values]) => {
      const sampleValues = [...values]
      return {
        name,
        sampleValues,
        inferredType: inferType(sampleValues),
      }
    })
}

const noFields: LayerFieldMetadata[] = []
type CachedFields = { sample?: VectorLayerProperties; fields: LayerFieldMetadata[] }
const fieldCache = new WeakMap<object, Map<string | undefined, CachedFields>>()

export function useLayerFieldMetadata(layer: LayerSpecification): LayerFieldMetadata[] {
  const sourceId = "source" in layer ? layer.source : undefined
  const sourceLayer = "source-layer" in layer ? layer["source-layer"] : undefined
  const source = useEditorUiStore((state) =>
    sourceId !== undefined && Object.hasOwn(state.sources, sourceId)
      ? state.sources[sourceId]
      : undefined,
  )
  const vectorLayerProps = useEditorUiStore((state) =>
    source?.type === "vector" && sourceId !== undefined && sourceLayer !== undefined
      ? state.vectorLayers[vectorLayerKey(sourceId, sourceLayer)]
      : undefined,
  )
  if (!source) return noFields

  let sourceFields = fieldCache.get(source)
  if (!sourceFields) {
    sourceFields = new Map()
    fieldCache.set(source, sourceFields)
  }
  const cached = sourceFields.get(sourceLayer)
  if (cached && cached.sample === vectorLayerProps) return cached.fields

  const fields = extractLayerFieldMetadata(layer, source, vectorLayerProps)
  sourceFields.set(sourceLayer, { sample: vectorLayerProps, fields })
  return fields
}
