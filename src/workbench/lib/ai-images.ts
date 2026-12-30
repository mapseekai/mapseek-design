import type { Map as MapLibreMap } from "maplibre-gl"
import i18n from "../i18n"

export type MapImage = { data: string; label: string }
export const MAX_IMAGES = 4
export const MAX_IMAGE_BYTES = 512 * 1024

// SDK 7 represents image attachments as file parts. Keep binary data out of text budgets.
export function isImagePart(part: unknown) {
  return !!part && typeof part === "object" && "type" in part && part.type === "file" &&
    "mediaType" in part && typeof part.mediaType === "string" && part.mediaType.startsWith("image/")
}

export function mapViewport(map: MapLibreMap) {
  const center = map.getCenter()
  return {
    crs: "EPSG:4326",
    center: [center.lng, center.lat],
    zoom: map.getZoom(),
    bearing: map.getBearing(),
    pitch: map.getPitch(),
    bounds: map.getBounds().toArray(),
  }
}

// Reused from Map Design Next's screenshots/capture.ts: read inside render,
// not after idle (WebGL may already have cleared its drawing buffer).
export function captureMap(
  map: MapLibreMap,
  revision: number,
  signal: AbortSignal,
): Promise<MapImage> {
  return new Promise((resolve, reject) => {
    const finish = (error?: unknown, image?: MapImage) => {
      clearTimeout(timer)
      map.off("render", capture)
      map.off("remove", removed)
      signal.removeEventListener("abort", abort)
      if (error) reject(error)
      else if (image) resolve(image)
      else reject(new Error("Missing captured map image"))
    }
    const abort = () => finish(signal.reason ?? new DOMException("Canceled", "AbortError"))
    const removed = () => finish(new Error(i18n.t("MAP_REMOVED: Map has been closed")))
    const capture = () => {
      try {
        if (!map.loaded() || map.isMoving()) return
        const source = map.getCanvas()
        finish(undefined, {
          data: imageData(source, source.width, source.height),
          label: i18n.t("Map screenshot · Draft {{revision}} · {{viewport}}", {
            revision,
            viewport: JSON.stringify(mapViewport(map)),
          }),
        })
      } catch (error) {
        finish(error)
      }
    }
    const timer = setTimeout(
      () => finish(new Error(i18n.t("MAP_CAPTURE_TIMEOUT: Map resources are still loading. Please try again."))),
      10_000,
    )
    if (signal.aborted) return abort()
    signal.addEventListener("abort", abort, { once: true })
    map.on("remove", removed)
    map.on("render", capture)
    map.triggerRepaint()
  })
}

function imageData(source: CanvasImageSource, width: number, height: number) {
  if (!width || !height) throw new Error("MAP_EMPTY_IMAGE")
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d")
  if (!context) throw new Error("MAP_CAPTURE_UNAVAILABLE")
  let scale = Math.min(1, 2048 / Math.max(width, height))
  for (;;) {
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    const data = canvas.toDataURL("image/png")
    if (!data.startsWith("data:image/png;base64,")) throw new Error("MAP_CAPTURE_FAILED")
    if (data.length <= Math.floor(MAX_IMAGE_BYTES / 3) * 4 + 22) return data
    if (canvas.width === 1 && canvas.height === 1) throw new Error("MAP_IMAGE_TOO_LARGE")
    scale /= 2
  }
}

export async function readMapImage(file: File, signal?: AbortSignal): Promise<MapImage> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024)
    throw new Error(i18n.t("AI_IMAGE_INVALID: Choose a PNG, JPEG, or WebP image under 10 MB"))
  signal?.throwIfAborted()
  const bitmap = await createImageBitmap(file)
  try {
    signal?.throwIfAborted()
    return { data: imageData(bitmap, bitmap.width, bitmap.height), label: file.name.slice(0, 160) }
  } finally {
    bitmap.close()
  }
}
