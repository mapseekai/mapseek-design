import type { Map as MapLibreMap } from "maplibre-gl"
import { z } from "zod"
import {
  queryRenderedFeaturesBounded,
  querySourceFeaturesBounded,
} from "maplibre-style-tools/maplibre"
import { queryMapFeaturesInputSchema } from "maplibre-style-tools/capabilities"

import { mapViewport } from "./ai-images"

export { captureMap, mapViewport, MAX_IMAGES, MAX_IMAGE_BYTES, readMapImage, type MapImage } from "./ai-images"
export const AI_MAP_QUERY_LIMITS = { maxFeatures: 50, maxSerializedBytes: 20 * 1024 }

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
