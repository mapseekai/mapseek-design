import type { SourceSpecification } from "maplibre-gl"
import type { StyleSpecificationWithId } from "./definitions"

export function sourceLayerCounts(layers: StyleSpecificationWithId["layers"]) {
  const counts = new Map<string, number>()
  for (const layer of layers) {
    if ("source" in layer) counts.set(layer.source, (counts.get(layer.source) ?? 0) + 1)
  }
  return counts
}

export function deleteSource(mapStyle: StyleSpecificationWithId, sourceId: string) {
  const references = sourceReferences(mapStyle, sourceId)
  if (references.length)
    throw new Error(`Source "${sourceId}" is still used by: ${references.join(", ")}`)
  const remainingSources = { ...mapStyle.sources }
  delete remainingSources[sourceId]
  return {
    ...mapStyle,
    sources: remainingSources,
  }
}

export function addSource(
  mapStyle: StyleSpecificationWithId,
  sourceId: string,
  source: SourceSpecification,
) {
  return changeSource(mapStyle, sourceId, source)
}

export function changeSource(
  mapStyle: StyleSpecificationWithId,
  sourceId: string,
  source: SourceSpecification,
) {
  const changedSources = {
    ...mapStyle.sources,
    [sourceId]: source,
  }
  return {
    ...mapStyle,
    sources: changedSources,
  }
}

export function sourceReferences(mapStyle: StyleSpecificationWithId, sourceId: string): string[] {
  return [
    ...mapStyle.layers
      .filter((layer) => "source" in layer && layer.source === sourceId)
      .map((layer) => layer.id),
    ...(mapStyle.terrain?.source === sourceId ? ["terrain"] : []),
  ]
}
