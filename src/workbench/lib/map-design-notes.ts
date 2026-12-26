import isEqual from "lodash.isequal"
import { hasLocalStyle } from "./store/stylestore"
import { z } from "zod"
import { MapStyleEditInputSchema } from "../../index"

export const mapNotesSchema = z
  .array(
    z.union([
      z.object({
        id: z.string(),
        createdAt: z.number().int().nonnegative().max(8640000000000000).optional(),
        text: z.string().max(4000),
        resolved: z.boolean(),
        scope: z.literal("location"),
        target: z.object({ anchor: z.tuple([z.number().finite(), z.number().finite()]) }),
      }),
      z.object({
        id: z.string(),
        createdAt: z.number().int().nonnegative().max(8640000000000000).optional(),
        text: z.string().max(4000),
        target: MapStyleEditInputSchema.shape.target,
        scope: MapStyleEditInputSchema.shape.scope,
        match: MapStyleEditInputSchema.shape.match,
        resolved: z.boolean(),
      }),
    ]),
  )
export type MapNote = z.infer<typeof mapNotesSchema>[number]

export function mapNotesStorageKeys(mapUid: string): { current: string } | null {
  return mapUid ? { current: "mapseek-design:notes:" + mapUid } : null
}

export function readMapNotes(keys: { current: string }): MapNote[] {
  return mapNotesSchema.parse(JSON.parse(localStorage.getItem(keys.current) ?? "[]"))
}

export class MapNoteConflict extends Error {}

export async function writeMapNotes(
  key: string,
  base: MapNote[],
  next: MapNote[],
  ensureOwner: () => void,
) {
  const commit = () => {
    // Only apply this panel's own changes. Preserve other tabs' additions and deletions.
    const latest = readMapNotes({ current: key })
    const merged = new Map(latest.map(note => [note.id, note]))
    const before = new Map(base.map(note => [note.id, note]))
    const after = new Map(mapNotesSchema.parse(next).map(note => [note.id, note]))
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      const original = before.get(id)
      const edited = after.get(id)
      const current = merged.get(id)
      if (isEqual(original, edited) || isEqual(current, edited)) continue
      if (!isEqual(original, current)) throw new MapNoteConflict()
      if (edited) merged.set(id, edited)
      else merged.delete(id)
    }
    const valid = mapNotesSchema.parse([...merged.values()])
    ensureOwner()
    // Store and return the same snapshot. JSON drops optional undefined fields
    // (match, sourceLayer, featureId) that would look like concurrent edits.
    const serialized = JSON.stringify(valid)
    localStorage.setItem(key, serialized)
    return JSON.parse(serialized) as MapNote[]
  }
  // Serialize the read/merge/write across tabs on browsers that support Web Locks.
  return navigator.locks ? navigator.locks.request(key, commit) : commit()
}

export async function markNotesProcessed(mapId: string, submitted: MapNote[], ensureOwner: () => void) {
  const keys = mapNotesStorageKeys(mapId)
  if (!keys) return
  // Match the persisted representation, which omits optional undefined fields.
  const sent = mapNotesSchema.parse(JSON.parse(JSON.stringify(submitted)))
  const current = readMapNotes(keys)
  const unchanged = current.filter(note => sent.some(snapshot => isEqual(snapshot, note)))
  if (unchanged.length) {
    const processed = unchanged.map(note => ({ ...note, resolved: true }))
    await writeMapNotes(keys.current, unchanged, processed, ensureOwner)
  }
}

export function orphanNoteGroups(currentId: string) {
  const groups: { id: string; notes: MapNote[] }[] = []
  const prefix = "mapseek-design:notes:"
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(prefix)) continue
      const id = key.slice(prefix.length)
      if (!id || id === currentId || hasLocalStyle(id)) continue
      try {
        const notes = readMapNotes({ current: key })
        if (notes.length) groups.push({ id, notes })
      } catch {
        // Leave unreadable groups untouched.
      }
    }
  } catch {
    // The main notes panel reports unavailable storage.
  }
  return groups
}
