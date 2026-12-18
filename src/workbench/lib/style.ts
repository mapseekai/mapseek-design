import { derefLayers } from "@maplibre/maplibre-gl-style-spec"
import type { StyleSpecification, LayerSpecification, SourceSpecification } from "maplibre-gl"
import tokens from "../config/tokens.json"
import type { StyleSpecificationWithId } from "./definitions"

// Empty style is always used if no style could be restored or fetched
const emptyStyle = ensureStyleValidity({
  version: 8,
  sources: {},
  layers: [],
})

function generateId() {
  return Math.random().toString(36).substring(2, 9)
}

function ensureHasId(style: StyleSpecification & { id?: string }): StyleSpecificationWithId {
  if ("id" in style && style.id) {
    return style as StyleSpecificationWithId
  }
  return { ...style, id: generateId() } as StyleSpecificationWithId
}

function ensureHasNoInteractive(style: StyleSpecificationWithId) {
  if (!style.layers.some((layer) => "interactive" in layer)) return style
  const changedLayers = style.layers.map((layer) => {
    if (!("interactive" in layer)) return layer
    const changedLayer: LayerSpecification & { interactive?: unknown } = { ...layer }
    delete changedLayer.interactive
    return changedLayer
  })

  return {
    ...style,
    layers: changedLayers,
  }
}

function ensureHasNoRefs(style: StyleSpecificationWithId) {
  if (!style.layers.some((layer) => "ref" in layer)) return style
  return {
    ...style,
    layers: derefLayers(style.layers),
  }
}

function fixLineMetrics(style: StyleSpecificationWithId): StyleSpecificationWithId {
  let changedSources: Record<string, SourceSpecification> | null = null
  for (const layer of style.layers) {
    if (layer.type === "line" && layer.paint && "line-gradient" in layer.paint && layer.paint["line-gradient"]) {
      const sourceId = layer.source
      const source = (changedSources ?? style.sources)[sourceId]
      if (source && source.type === "geojson" && !source.lineMetrics) {
        if (!changedSources) changedSources = { ...style.sources }
        changedSources[sourceId] = { ...source, lineMetrics: true }
      }
    }
  }

  if (!changedSources) return style
  return {
    ...style,
    sources: changedSources,
  }
}

function ensureStyleValidity(style: StyleSpecification): StyleSpecificationWithId {
  return fixLineMetrics(ensureHasNoInteractive(ensureHasNoRefs(ensureHasId(style))))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function hasInvalidLayerIds(layers: readonly { id: string }[]) {
  const ids = new Set<string>()
  for (const { id } of layers) {
    if (!id.trim() || ids.has(id)) return true
    ids.add(id)
  }
  return false
}

export function parseImportedStyle(value: unknown): StyleSpecificationWithId {
  if (!isRecord(value) || !isRecord(value.sources) || !Array.isArray(value.layers)) {
    throw new TypeError("A style must contain a sources object and a layers array.")
  }
  if (value.version !== 8) throw new TypeError("Expected a version 8 style.")
  if (value.id !== undefined && typeof value.id !== "string") {
    throw new TypeError("Invalid style ID.")
  }
  for (const [id, source] of Object.entries(value.sources)) {
    if (!isRecord(source) || typeof source.type !== "string" ||
        (source.url !== undefined && typeof source.url !== "string")) {
      throw new TypeError(`Invalid source: ${id}`)
    }
  }
  for (const [index, layer] of value.layers.entries()) {
    if (!isRecord(layer) || typeof layer.id !== "string" ||
        (typeof layer.type !== "string" && typeof layer.ref !== "string") ||
        (layer.source !== undefined && typeof layer.source !== "string") ||
        (layer["source-layer"] !== undefined && typeof layer["source-layer"] !== "string") ||
        (layer.paint !== undefined && !isRecord(layer.paint)) ||
        (layer.layout !== undefined && !isRecord(layer.layout))) {
      throw new TypeError(`Invalid layer at layers[${index}]. Check id, type, source, source-layer, paint and layout.`)
    }
  }
  if (hasInvalidLayerIds(value.layers)) {
    throw new TypeError("Layer IDs must be nonempty and unique.")
  }
  if (value.sprite !== undefined && typeof value.sprite !== "string" &&
      !(Array.isArray(value.sprite) && value.sprite.every(entry =>
        isRecord(entry) && typeof entry.id === "string" && typeof entry.url === "string"))) {
    throw new TypeError("Invalid sprite configuration.")
  }
  if (value.glyphs !== undefined && typeof value.glyphs !== "string") {
    throw new TypeError("Invalid glyphs URL.")
  }
  return ensureStyleValidity(value as unknown as StyleSpecification)
}

function indexOfLayer(layers: LayerSpecification[], layerId: string) {
  for (let i = 0; i < layers.length; i++) {
    if (layers[i].id === layerId) {
      return i
    }
  }
  return null
}

function getAccessToken(
  sourceName: string,
  mapStyle: StyleSpecification,
  opts: { allowFallback?: boolean },
) {
  const metadata = (mapStyle.metadata as Record<string, unknown> | undefined) ?? {}
  const rawToken = metadata[`maputnik:${sourceName}_access_token`]
  let accessToken = typeof rawToken === "string" ? rawToken : undefined

  if (opts.allowFallback && !accessToken) {
    accessToken = tokens[sourceName as keyof typeof tokens]
  }

  return accessToken
}

function replaceSourceAccessToken(mapStyle: StyleSpecification, sourceName: string, opts = {}) {
  const source = mapStyle.sources[sourceName]
  if (!source) return mapStyle
  if (!("url" in source) || !source.url) return mapStyle

  let authSourceName = sourceName
  if (sourceName === "thunderforest_transport" || sourceName === "thunderforest_outdoors") {
    authSourceName = "thunderforest"
  } else if ("url" in source && source.url?.match(/\.stadiamaps\.com/)) {
    // The code currently usually assumes openmaptiles == MapTiler,
    // so we need to check the source URL.
    authSourceName = "stadia"
  } else if ("url" in source && source.url?.match(/\.locationiq\.com/)) {
    authSourceName = "locationiq"
  }

  const accessToken = getAccessToken(authSourceName, mapStyle, opts)

  if (!accessToken) {
    // Early exit.
    return mapStyle
  }

  let sourceUrl: string
  if (authSourceName === "stadia") {
    // Stadia Maps does not always require an API key,
    // so there is no placeholder in our styles.
    // We append it at the end of the URL when exporting if necessary.
    sourceUrl = `${source.url}?api_key=${accessToken}`
  } else {
    sourceUrl = source.url.replace("{key}", accessToken)
  }

  const changedSources = {
    ...mapStyle.sources,
    [sourceName]: {
      ...source,
      url: sourceUrl,
    },
  }
  const changedStyle = {
    ...mapStyle,
    sources: changedSources,
  }
  return changedStyle
}

function replaceAccessTokens(mapStyle: StyleSpecification, opts = {}) {
  let changedStyle = mapStyle

  Object.keys(mapStyle.sources).forEach((sourceName) => {
    changedStyle = replaceSourceAccessToken(changedStyle, sourceName, opts)
  })

  if (
    mapStyle.glyphs &&
    (mapStyle.glyphs.match(/\.tilehosting\.com/) || mapStyle.glyphs.match(/\.maptiler\.com/))
  ) {
    const newAccessToken = getAccessToken("openmaptiles", mapStyle, opts)
    if (newAccessToken) {
      changedStyle = {
        ...changedStyle,
        glyphs: mapStyle.glyphs.replace("{key}", newAccessToken),
      }
    }
  }

  return changedStyle
}

const tokenKeys = [
  "maputnik:openmaptiles_access_token",
  "maputnik:thunderforest_access_token",
  "maputnik:stadia_access_token",
  "maputnik:locationiq_access_token",
]

export function accessTokenMetadata(metadata: unknown) {
  const result: Record<string, string> = {}
  if (isRecord(metadata)) {
    for (const key of tokenKeys) {
      const value = metadata[key]
      if (typeof value === "string") result[key] = value
    }
  }
  return result
}

function stripAccessTokens(mapStyle: StyleSpecification) {
  const metadata = mapStyle.metadata
  if (!isRecord(metadata) || !tokenKeys.some(key => Object.hasOwn(metadata, key))) return mapStyle
  const copy = { ...metadata }
  for (const key of tokenKeys) delete copy[key]
  return { ...mapStyle, metadata: copy }
}

export default {
  ensureStyleValidity,
  emptyStyle,
  indexOfLayer,
  generateId,
  getAccessToken,
  replaceAccessTokens,
  stripAccessTokens,
}
