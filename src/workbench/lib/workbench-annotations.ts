import { useEffect, useMemo, useRef, useState } from "react"
import i18n from "../i18n"
import { mapNotesSchema, type MapNote } from "./map-design-notes"
import {
  StorageConflict, useStorageRefresh, useWorkbenchStorage, type RecordChange, type RecordClient, type StorageSession,
  type StoredRecord,
} from "./workbench-storage"

export type WorkbenchAnnotation =
  | { kind: "draft"; note: MapNote }
  | { kind: "note"; note: MapNote; draftId?: string }

type Client = RecordClient<WorkbenchAnnotation>
type Annotation = StoredRecord<WorkbenchAnnotation>

function submitted(record: Annotation): MapNote {
  if (record.value.kind !== "note" || record.value.note.id !== record.id) throw new Error("MAP_NOTES_INVALID")
  const [note] = mapNotesSchema.parse([record.value.note])
  return { ...note, version: record.version }
}

export async function readSubmittedNote(storage: StorageSession, id: string): Promise<MapNote | null> {
  if (!storage.notes) return null
  const record = await storage.notes.read(id)
  return record && submitted(record)
}

async function listGroup(client: Client, group: WorkbenchAnnotation["kind"]) {
  const records: Annotation[] = []
  let cursor: string | undefined
  do {
    const page = await client.list({ group, cursor, limit: 50 })
    for (const item of page.items) {
      if (item.value.kind !== group) throw new Error("MAP_NOTES_INVALID")
      if (group === "draft") mapNotesSchema.parse([item.value.note])
      records.push(item)
    }
    cursor = page.next
  } while (cursor)
  return records
}

export function useAnnotations(enabled: boolean, onError: (message: string) => void) {
  const storage = useWorkbenchStorage()
  const client = enabled && storage?.isCurrent() ? storage.notes : undefined
  const refresh = useStorageRefresh()
  const [snapshot, setSnapshot] = useState<{ client: Client; notes: MapNote[]; drafts: Annotation[] }>()
  const report = useRef(onError)
  useEffect(() => { report.current = onError })
  useEffect(() => {
    if (!client) return
    let active = true
    void Promise.all([listGroup(client, "note"), listGroup(client, "draft")])
      .then(([records, drafts]) => {
        const notes = records.map(submitted)
        if (active && storage?.isCurrent()) setSnapshot({ client, notes, drafts })
      })
      .catch(() => {
        if (active && storage?.isCurrent()) report.current(i18n.t("Failed to load notes. Please retry."))
      })
    return () => { active = false }
  }, [client, refresh, storage])
  return snapshot?.client === client ? snapshot : undefined
}

// Keep the draft's own version distinct from the submitted version the user started editing.
export function useAnnotationDraft(onError: (message: string) => void) {
  const storage = useWorkbenchStorage()
  const active = useRef<{ id: string; expectedVersion?: string | null; note: MapNote } | null>(null)
  const report = useRef(onError)
  useEffect(() => { report.current = onError })
  return useMemo(() => {
    function begin(note: MapNote, existing?: Annotation) {
      active.current = {
        id: existing?.id ?? "draft:" + crypto.randomUUID(),
        expectedVersion: existing?.version ?? null,
        note,
      }
    }
    function change(note: MapNote) {
      if (!storage?.notes || !storage.isCurrent()) return
      if (!active.current || active.current.note.id !== note.id) begin(note)
      const draft = active.current
      if (!draft) return
      draft.note = note
      const { id, expectedVersion } = draft
      draft.expectedVersion = undefined
      void storage.notes.write([{ id, group: "draft", expectedVersion, value: { kind: "draft", note } }])
        .then(([record]) => {
          if (active.current !== draft && storage.isCurrent()) storage.refresh()
          else if (record && draft.note === note) draft.expectedVersion = record.version
        })
        .catch(error => {
          if (error instanceof StorageConflict) draft.expectedVersion = expectedVersion
          if (storage.isCurrent()) report.current(i18n.t("Failed to sync draft. Please keep your input and check sync status."))
        })
    }
    function close() {
      const draft = active.current
      active.current = null
      if (draft?.expectedVersion && storage?.isCurrent()) storage.refresh()
    }
    async function save(note: MapNote) {
      const draft = active.current
      const saved = await submitNote(storage, note, draft?.note.id === note.id ? draft : undefined)
      active.current = null
      return saved
    }
    return { begin, change, close, save, get id() { return active.current?.id } }
  }, [storage])
}

export async function submitNote(
  storage: StorageSession | undefined,
  input: MapNote,
  draft?: { id: string; expectedVersion?: string | null },
) {
  if (!storage?.notes || !storage.isCurrent()) throw new Error("MAP_NOTES_SESSION_CHANGED")
  const [{ version, ...note }] = mapNotesSchema.parse([input])
  const changes: RecordChange<WorkbenchAnnotation>[] = [{
    id: note.id,
    group: "note",
    expectedVersion: version ?? null,
    value: { kind: "note", note, draftId: draft?.id },
  }]
  if (draft && draft.expectedVersion !== null) {
    changes.push({ id: draft.id, group: "draft", value: null, expectedVersion: draft.expectedVersion })
  }
  const [saved] = await storage.notes.write(changes)
  if (!saved) throw new Error("MAP_NOTES_SAVE_FAILED")
  return submitted(saved)
}

export async function resolveSubmittedNotes(storage: StorageSession, notes: MapNote[], ensureOwner: () => void) {
  if (!storage.notes) return
  for (const note of notes) {
    if (note.resolved || !note.version) continue
    const latest = await readSubmittedNote(storage, note.id)
    if (latest?.version !== note.version) continue
    ensureOwner()
    await submitNote(storage, { ...latest, resolved: true })
  }
}
