import type { StyleSpecification } from "maplibre-gl"
import { MapResources } from "./map-resources"

type MetadataRequest = RequestInit & { url: string }
type ResourceRequest = (url: string, type: "Glyphs" | "SpriteJSON" | "SpriteImage") => MetadataRequest | Promise<MetadataRequest>
async function loadJSON<T>(
  url: string, defaultValue: T, resources: MapResources, request?: ResourceRequest, type: "Glyphs" | "SpriteJSON" = "SpriteJSON",
): Promise<T> {
  const resource = await request?.(url, type)
  try {
    return (await resources.get(resource?.url ?? url, false, resource)).data as T
  } catch (error) {
    if (resource?.headers || (error instanceof Error && error.name === "AbortError")) throw error
    console.warn("Can not load metadata for " + url + ", using default value " + defaultValue, error)
    return defaultValue
  }
}

export async function downloadGlyphsMetadata(
  urlTemplate: string, resources = new MapResources(() => false), request?: ResourceRequest,
): Promise<string[]> {
  if (!urlTemplate) return []

  // Special handling because Tileserver GL serves the fontstacks metadata differently
  // https://github.com/klokantech/tileserver-gl/pull/104#issuecomment-274444087
  const urlObj = new URL(urlTemplate, globalThis.location?.href ?? "http://localhost/")
  const normPathPart =
    "/" + encodeURIComponent("{fontstack}") + "/" + encodeURIComponent("{range}") + ".pbf"
  if (urlObj.pathname === normPathPart) {
    urlObj.pathname = "/fontstacks.json"
  } else {
    if (!urlObj.pathname.endsWith(normPathPart) && /%7B(fontstack|range)%7D/i.test(urlObj.href)) return []
    urlObj.pathname = urlObj.pathname.replace(normPathPart, ".json")
  }
  const url = urlObj.toString()
  const fonts = await loadJSON(url, [] as string[], resources, request, "Glyphs")
  return [...new Set(fonts)]
}

export type SpritePreview = { image: string; x: number; y: number; width: number; height: number }

export async function downloadSpriteMetadata(
  sprite: StyleSpecification["sprite"],
  onPreviews?: (previews: Record<string, SpritePreview>) => void,
  request?: ResourceRequest,
  resources = new MapResources(() => false),
): Promise<string[]> {
  if (!sprite) {
    onPreviews?.({})
    return []
  }
  const sprites = typeof sprite === "string" ? [{ id: "default", url: sprite }] : sprite
  const previews: Record<string, SpritePreview> = {}
  const groups = await Promise.all(
    sprites.map(async ({ id, url: baseUrl }) => {
      const loadAtlas = async (suffix: string) => {
        const url = new URL(baseUrl, globalThis.location?.href ?? "http://localhost/")
        url.pathname += suffix + ".json"
        const icons = await loadJSON(url.toString(), {} as Record<string, unknown>, resources, request)
        if (!onPreviews || !Object.keys(icons).length) return { icons, blob: undefined }
        url.pathname = url.pathname.replace(/\.json$/, ".png")
        const resource = await request?.(url.toString(), "SpriteImage")
        const { data } = await resources.get(resource?.url ?? url.toString(), true, resource)
        return { icons, blob: data as Blob }
      }

      // Match MapLibre's atlas resolution while preserving previews on 1x-only servers.
      const retina = onPreviews && globalThis.devicePixelRatio > 1
        ? await loadAtlas("@2x").catch(error => {
            if (error?.name === "AbortError") throw error
            return undefined
          })
        : undefined
      const { icons, blob } = retina?.blob ? retina : await loadAtlas("")
      if (blob) {
        const image = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result as string)
          reader.onerror = () => reject(reader.error)
          reader.readAsDataURL(blob)
        })
        for (const [name, raw] of Object.entries(icons)) {
          const entry = raw as { x: number; y: number; width: number; height: number }
          if (
            ![entry.x, entry.y, entry.width, entry.height].every(Number.isFinite) ||
            entry.width <= 0 ||
            entry.height <= 0
          )
            continue
          previews[id === "default" ? name : `${id}:${name}`] = {
            image,
            x: entry.x,
            y: entry.y,
            width: entry.width,
            height: entry.height,
          }
        }
      }
      return Object.keys(icons).map((name) => (id === "default" ? name : `${id}:${name}`))
    }),
  )
  onPreviews?.(previews)
  return [...new Set(groups.flat())]
}
