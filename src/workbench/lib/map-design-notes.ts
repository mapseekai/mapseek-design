import isEqual from "lodash.isequal"
import i18n from "../i18n"
import { hasLocalStyle } from "./store/stylestore"
import { z } from "zod"
import { MapStyleEditInputSchema } from "../../index"

const metadata = {
  id: z.string(),
  createdAt: z.number().int().nonnegative().max(8640000000000000).optional(),
  text: z.string().max(4000),
  resolved: z.boolean(),
  revisionId: z.string().optional(),
  version: z.string().optional(),
}
export const mapNotesSchema = z.array(z.union([
  z.object({
    ...metadata,
    scope: z.literal("location"),
    target: z.object({ anchor: z.tuple([z.number().finite(), z.number().finite()]) }),
  }),
  z.object({
    ...metadata,
    target: MapStyleEditInputSchema.shape.target,
    scope: MapStyleEditInputSchema.shape.scope,
    match: MapStyleEditInputSchema.shape.match,
  }),
  z.object({
    ...metadata,
    scope: z.enum(["document", "revision"]),
    target: z.object({}),
  }),
]))
export type MapNote = z.infer<typeof mapNotesSchema>[number]

export function isTextNote(note: MapNote): note is Extract<MapNote, { scope: "document" | "revision" }> {
  return note.scope === "document" || note.scope === "revision"
}

export function noteLabel(note: MapNote) {
  if (isTextNote(note)) return note.scope === "revision" ? i18n.t("Revision note") : i18n.t("Document note")
  return note.scope === "location" ? i18n.t("Location note") : note.target.layerId
}

export type WorkbenchNotes = {
  /** Exact browser storage key. Return null to disable notes for this scope. */
  noteKey(): string | null
  /** Return the latest snapshot for this key, including changes from other tabs. */
  readNotes?(): MapNote[]
}

export function mapNotesStorageKeys(mapUid: string, host?: Partial<WorkbenchNotes>): { current: string } | null {
  if (host?.noteKey) {
    const key = host.noteKey()
    return key ? { current: key } : null
  }
  return mapUid ? { current: "mapseek-design:notes:" + mapUid } : null
}

export function readMapNotes(keys: { current: string }, host?: Partial<WorkbenchNotes>): MapNote[] {
  if (host?.noteKey && host.noteKey() !== keys.current) throw new Error("MAP_NOTES_SESSION_CHANGED")
  if (host?.readNotes) return mapNotesSchema.parse(host.readNotes())
  return mapNotesSchema.parse(JSON.parse(localStorage.getItem(keys.current) ?? "[]"))
}

export class MapNoteConflict extends Error {}

export async function writeMapNotes(
  key: string,
  base: MapNote[],
  next: MapNote[],
  ensureOwner: () => void,
  host?: Partial<WorkbenchNotes>,
) {
  const commit = () => {
    // Only apply this panel's own changes. Preserve other tabs' additions and deletions.
    const latest = readMapNotes({ current: key }, host)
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

export async function markNotesProcessed(
  mapId: string,
  submitted: MapNote[],
  ensureOwner: () => void,
  host?: WorkbenchNotes,
) {
  const key = mapNotesStorageKeys(mapId, host)?.current
  if (!key) return
  // Match the persisted representation, which omits optional undefined fields.
  const sent = mapNotesSchema.parse(JSON.parse(JSON.stringify(submitted)))
  const current = readMapNotes({ current: key }, host)
  const unchanged = current.filter(note => sent.some(snapshot => isEqual(snapshot, note)))
  if (unchanged.length) {
    const processed = unchanged.map(note => ({ ...note, resolved: true }))
    await writeMapNotes(key, unchanged, processed, ensureOwner, host)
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
