import { z } from "zod"
import { MapStyleEditInputSchema } from "../../index"

export const mapNotesSchema = z
  .array(
    z.object({
      id: z.string(),
      text: z.string().max(4000),
      target: MapStyleEditInputSchema.shape.target,
      scope: MapStyleEditInputSchema.shape.scope,
      match: MapStyleEditInputSchema.shape.match,
      resolved: z.boolean(),
    }),
  )
  .max(50)
export type MapNote = z.infer<typeof mapNotesSchema>[number]

export function mapNotesStorageKeys(mapUid: string): { current: string } | null {
  return mapUid ? { current: "mapseek-design:notes:" + mapUid } : null
}

export function readMapNotes(keys: { current: string }): MapNote[] {
  return mapNotesSchema.parse(JSON.parse(localStorage.getItem(keys.current) ?? "[]"))
}
