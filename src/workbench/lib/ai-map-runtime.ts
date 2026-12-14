import type { Map as MapLibreMap } from "maplibre-gl"
import { z } from "zod"
import {
  queryRenderedFeaturesBounded,
  querySourceFeaturesBounded,
} from "maplibre-style-tools/maplibre"
import { queryMapFeaturesInputSchema } from "maplibre-style-tools/capabilities"

export type MapImage = { data: string; label: string }
export const MAX_IMAGES = 4
export const MAX_IMAGE_BYTES = 512 * 1024
export const AI_MAP_QUERY_LIMITS = { maxFeatures: 50, maxSerializedBytes: 20 * 1024 }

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
    const removed = () => finish(new Error("MAP_REMOVED：地图已经关闭"))
    const capture = () => {
      try {
        if (!map.loaded() || map.isMoving()) return
        const source = map.getCanvas()
        finish(undefined, {
          data: imageData(source, source.width, source.height),
          label: `地图截图 · 草稿 ${revision} · ${JSON.stringify(mapViewport(map))}`,
        })
      } catch (error) {
        finish(error)
      }
    }
    const timer = setTimeout(
      () => finish(new Error("MAP_CAPTURE_TIMEOUT：地图资源尚未加载完成，请重试")),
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

export async function readMapImage(file: File): Promise<MapImage> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024)
    throw new Error("AI_IMAGE_INVALID：请选择 10 MB 以内的 PNG、JPEG 或 WebP 图片")
  const bitmap = await createImageBitmap(file)
  try {
    return { data: imageData(bitmap, bitmap.width, bitmap.height), label: file.name.slice(0, 160) }
  } finally {
    bitmap.close()
  }
}

const coordinate = z.tuple([z.number().min(-180).max(180), z.number().min(-85).max(85)])
const cameraSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("jump"),
      center: coordinate.optional(),
      zoom: z.number().min(0).max(24).optional(),
      bearing: z.number().min(-180).max(180).optional(),
      pitch: z.number().min(0).max(85).optional(),
    })
    .strict(),
  z.object({ action: z.literal("fitBounds"), bounds: z.tuple([coordinate, coordinate]) }).strict(),
  z.object({ action: z.literal("resetNorth") }).strict(),
])

export function moveMap(map: MapLibreMap, input: unknown) {
  const args = cameraSchema.parse(input)
  if (args.action === "jump") {
    const { action: _, ...camera } = args
    map.jumpTo(camera)
  } else if (args.action === "resetNorth") map.jumpTo({ bearing: 0, pitch: 0 })
  else {
    if (args.bounds[0][1] > args.bounds[1][1]) throw new Error("AI_INVALID_BOUNDS")
    map.fitBounds(args.bounds, { padding: 40, duration: 0, maxZoom: 20 })
  }
  return mapViewport(map)
}

export function queryMap(map: MapLibreMap, input: unknown) {
  const { target, ...args } = queryMapFeaturesInputSchema.parse(input)
  const result =
    target === "source"
      ? querySourceFeaturesBounded(
          map,
          args as Parameters<typeof querySourceFeaturesBounded>[1],
          AI_MAP_QUERY_LIMITS,
        )
      : queryRenderedFeaturesBounded(map, args, AI_MAP_QUERY_LIMITS)
  if (!result.ok) throw new Error(result.error?.message ?? "MAP_QUERY_FAILED")
  return { ...result, scope: "当前已加载的瓦片，并非完整数据集" }
}
