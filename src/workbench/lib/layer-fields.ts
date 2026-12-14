export const FIELD_SAMPLE_LIMIT = 24

export function vectorLayerKey(sourceId: string, sourceLayer: string): string {
  return JSON.stringify([sourceId, sourceLayer])
}

export type VectorLayerProperties = Record<string, Record<string, unknown>>
export type VectorLayers = Record<string, VectorLayerProperties>
