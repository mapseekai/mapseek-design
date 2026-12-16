import type { StyleSpecification } from "maplibre-gl"
type ResourceRequest = (url: string) => RequestInit & { url: string }
async function loadJSON<T>(url: string, defaultValue: T, request?: ResourceRequest): Promise<T> {
  const resource = request?.(url)
  try {
    const response = await fetch(resource?.url ?? url, {
      mode: "cors",
      credentials: "same-origin",
      ...resource,
    })
    if (!response.ok) {
      throw new Error("Failed to load metadata for " + url)
    }
    return await response.json()
  } catch (error) {
    if (resource?.headers) throw error
    console.warn("Can not load metadata for " + url + ", using default value " + defaultValue, error)
    return defaultValue
  }
}

export async function downloadGlyphsMetadata(urlTemplate: string): Promise<string[]> {
  if (!urlTemplate) return []

  // Special handling because Tileserver GL serves the fontstacks metadata differently
  // https://github.com/klokantech/tileserver-gl/pull/104#issuecomment-274444087
  const urlObj = new URL(urlTemplate, globalThis.location?.href ?? "http://localhost/")
  const normPathPart =
    "/" + encodeURIComponent("{fontstack}") + "/" + encodeURIComponent("{range}") + ".pbf"
  if (urlObj.pathname === normPathPart) {
    urlObj.pathname = "/fontstacks.json"
  } else {
    urlObj.pathname = urlObj.pathname.replace(normPathPart, ".json")
  }
  const url = urlObj.toString()
  const fonts = await loadJSON(url, [] as string[])
  return [...new Set(fonts)]
}

export type SpritePreview = { image: string; x: number; y: number; width: number; height: number }

export async function downloadSpriteMetadata(
  sprite: StyleSpecification["sprite"],
  onPreviews?: (previews: Record<string, SpritePreview>) => void,
  request?: ResourceRequest,
): Promise<string[]> {
  if (!sprite) {
    onPreviews?.({})
    return []
  }
  const sprites = typeof sprite === "string" ? [{ id: "default", url: sprite }] : sprite
  const previews: Record<string, SpritePreview> = {}
  const groups = await Promise.all(
    sprites.map(async ({ id, url: baseUrl }) => {
      const url = new URL(baseUrl, globalThis.location?.href ?? "http://localhost/")
      url.pathname += ".json"
      const icons = await loadJSON(url.toString(), {} as Record<string, unknown>, request)
      if (onPreviews && Object.keys(icons).length) {
        url.pathname = url.pathname.replace(/\.json$/, ".png")
        const resource = request?.(url.toString())
        const response = await fetch(resource?.url ?? url.toString(), {
          mode: "cors",
          credentials: "same-origin",
          ...resource,
        })
        if (!response.ok) throw new Error(`Sprite image HTTP ${response.status}`)
        const blob = await response.blob()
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
