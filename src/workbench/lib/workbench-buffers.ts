import i18n from "../i18n"
import type { EditorUiStore } from "./store/editor-ui-store"
import { StorageConflict, type RecordClient, type StorageSession, type StoredRecord } from "./workbench-storage"

export type WorkbenchBuffer = {
  kind: "style" | "layer" | "expression" | "json" | "form"
  target: string[]
  text: string
  revisionId?: string
}

type Field = {
  value?: WorkbenchBuffer
  generation: number
  version: string | null
  pending?: boolean
  failed?: boolean
  deleting?: boolean
  conflict?: boolean
}

const group = "invalid"
const gate = "host-buffers"
const empty: Field = { generation: 0, version: null }

export function createBufferStore(
  session: StorageSession,
  client: RecordClient<WorkbenchBuffer>,
  ui: EditorUiStore,
) {
  let fields = new Map<string, Field>()
  let loaded = false
  let active = false
  const listeners = new Set<() => void>()

  function publish() {
    const errors: string[] = []
    if (!loaded) errors.push(i18n.t("Checking unfinished edits, please save later."))
    for (const { value, pending, failed } of fields.values()) {
      if (value) errors.push(i18n.t("Please fix or discard unfinished edits · {{target}}", { target: value.target.join(" / ") || i18n.t("Style JSON") }))
      else if (pending || failed) errors.push(i18n.t("Clearing unfinished edits, please wait for sync to finish."))
    }
    ui.getState().setDraftErrors(gate, errors)
    listeners.forEach((listener) => listener())
  }

  async function load(signal: AbortSignal) {
    if (!session.isCurrent()) return
    const before = fields
    const records = new Map<string, StoredRecord<WorkbenchBuffer>>()
    try {
      let cursor: string | undefined
      do {
        const page = await client.list({ group, cursor })
        if (signal.aborted || !session.isCurrent()) return
        for (const item of page.items) records.set(item.id, item)
        cursor = page.next
      } while (cursor)
    } catch {
      // A failed read cannot authorize submission or deletion of an unknown draft.
      return
    }
    const next = new Map(fields)
    for (const id of new Set([...fields.keys(), ...records.keys()])) {
      const previous = fields.get(id)
      const record = records.get(id)
      if (before.get(id) !== previous || previous?.pending) continue
      if (previous?.failed && (previous.deleting ? !!record : previous.value?.text !== record?.value.text)) continue
      if (!previous?.failed && previous?.version === record?.version) continue
      next.set(id, {
        value: record?.value,
        generation: (previous?.generation ?? 0) + 1,
        version: record?.version ?? null,
      })
    }
    fields = next
    loaded = true
    publish()
  }

  function change(id: string, value: WorkbenchBuffer | undefined, discard = false) {
    if (!loaded || !session.isCurrent() || !active) return
    const previous = fields.get(id) ?? empty
    if (!value && !previous.value) return
    if (previous.conflict && discard) {
      // Drop only our rejected input. The competing version stays intact.
      void client.read(id).then(record => {
        if (!active || !session.isCurrent() || fields.get(id) !== previous) return
        fields = new Map(fields).set(id, {
          value: record?.value, generation: previous.generation + 1, version: record?.version ?? null,
        })
        publish()
      }).catch(() => { /* Keep local text for retry. */ })
      return
    }
    const entry = {
      value,
      generation: previous.generation + Number(discard),
      version: previous.version,
      pending: true,
    }
    fields = new Map(fields).set(id, entry)
    publish()
    // The client resolves the preceding write's version when changes queue on the same field.
    void client.write([{
      id, group, value: value ?? null,
      expectedVersion: previous.pending ? undefined : previous.version,
    }]).then(([record]) => {
      if (!active || !session.isCurrent() || fields.get(id) !== entry) return
      fields = new Map(fields).set(id, {
        ...entry, pending: false, version: record?.version ?? null,
      })
      publish()
    }).catch((error: unknown) => {
      if (!active || !session.isCurrent() || fields.get(id) !== entry) return
      fields = new Map(fields).set(id, {
        ...entry, value: value ?? previous.value, pending: false, failed: true,
        generation: entry.generation + Number(!value),
        deleting: !value, conflict: error instanceof StorageConflict,
      })
      publish()
    })
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    getFields: () => fields,
    field: (id: string) => loaded ? fields.get(id) ?? empty : undefined,
    start() {
      active = true
      publish()
      return () => {
        active = false
        ui.getState().setDraftErrors(gate, [])
      }
    },
    load,
    change,
  }
}
