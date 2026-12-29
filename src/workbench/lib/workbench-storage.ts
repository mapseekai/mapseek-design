import type { WorkbenchEdit } from "./workbench-edits"
import type { WorkbenchAnnotation } from "./workbench-annotations"
import type { WorkbenchBuffer } from "./workbench-buffers"
import type { WorkbenchChat } from "./workbench-chat"
import { createContext, useContext, useSyncExternalStore } from "react"

export type StoredRecord<T> = { id: string; version: string; updatedAt: number; value: T }
export type RecordPage<T> = { items: StoredRecord<T>[]; next?: string }
export type RecordQuery = { group?: string; cursor?: string; limit?: number }
export type RecordChange<T> = { id: string; value: T | null; group?: string; expectedVersion?: string | null }

export type StorageRequest = { scope: string; signal: AbortSignal; schemaVersion: 1 }
export type WorkbenchRecords<T> = {
  read(input: StorageRequest & { id: string }): Promise<StoredRecord<T> | null>
  list(input: StorageRequest & RecordQuery): Promise<RecordPage<T>>
  history(input: StorageRequest & { id: string; cursor?: string }): Promise<RecordPage<T>>
  write(input: StorageRequest & {
    operationId: string
    changes: (RecordChange<T> & { expectedVersion: string | null })[]
  }): Promise<(StoredRecord<T> | null)[]>
}
export class StorageConflict<T = unknown> extends Error {
  constructor(readonly latest: StoredRecord<T> | null) { super("Storage conflict") }
}
export type RecordClient<T> = {
  setBase(id: string, version: string | null): void
  read(id: string, mode?: "preview"): Promise<StoredRecord<T> | null>
  list(query?: RecordQuery, mode?: "preview"): Promise<RecordPage<T>>
  history(id: string, cursor?: string): Promise<RecordPage<T>>
  write(changes: RecordChange<T>[]): Promise<(StoredRecord<T> | null)[]>
}
export type WorkbenchFiles = {
  upload(input: StorageRequest & { operationId: string; file: Blob; name: string }): Promise<string>
  download(input: StorageRequest & { ref: string }): Promise<Blob>
}
export type WorkbenchStorage = {
  label: string
  scopeKey(): string | null
  edits?: WorkbenchRecords<WorkbenchEdit>
  notes?: WorkbenchRecords<WorkbenchAnnotation>
  cartography?: WorkbenchRecords<WorkbenchChat>
  buffers?: WorkbenchRecords<WorkbenchBuffer>
  files?: WorkbenchFiles
  flush?(input: StorageRequest): Promise<void>
  connect?(controls: WorkbenchSyncControls): void | (() => void)
  dispose?(scope: string): void
}
export type StorageStatus = {
  phase: "idle" | "loading" | "pending" | "synced" | "failed" | "conflict" | "disabled"
  refresh: number
  requiresReopen?: boolean
}
export type StorageSession = {
  scope: string | null
  label: string
  signal: AbortSignal
  currentRevisionId?: string
  edits?: RecordClient<WorkbenchEdit>
  notes?: RecordClient<WorkbenchAnnotation>
  cartography?: RecordClient<WorkbenchChat>
  buffers?: RecordClient<WorkbenchBuffer>
  upload?(file: Blob, name: string): Promise<string>
  download?(ref: string): Promise<Blob>
  isCurrent(): boolean
  getSnapshot(): StorageStatus
  subscribe(notify: () => void): () => void
  defer(promise: Promise<unknown>): void
  retry(): Promise<void>
  flush(): Promise<void>
  refresh(): void
  dispose(): void
}
export type WorkbenchSyncControls = Pick<StorageSession, "flush" | "retry" | "getSnapshot" | "subscribe">
export const WorkbenchStorageContext = createContext<StorageSession | undefined>(undefined)
export function useWorkbenchStorage() {
  return useContext(WorkbenchStorageContext)
}
const noop = () => () => {}
export function useStorageRefresh() {
  const storage = useWorkbenchStorage()
  const read = () => storage?.getSnapshot().refresh ?? 0
  return useSyncExternalStore(storage?.subscribe ?? noop, read, read)
}
type PendingBatch = {
  ids: string[]
  retainUntilRetry?: boolean
  send(): Promise<void>
  resolve(): void
  reject(error: unknown): void
}

export function createStorageSession(host?: WorkbenchStorage): StorageSession | undefined {
  if (!host) return
  const scope = host.scopeKey()
  const controller = new AbortController()
  const signal = controller.signal
  const listeners = new Set<() => void>()
  const queues: PendingBatch[][] = []
  const running = new Map<PendingBatch[], Promise<void>>()
  const stalled = new Set<PendingBatch[]>()
  const preparing = new Set<Promise<void>>()
  let reads = 0
  let failed = false
  let conflict = false
  let editConflict: StorageConflict | undefined
  let snapshot: StorageStatus = { phase: scope === null ? "disabled" : "idle", refresh: 0 }
  function publish(refresh = false) {
    const phase = scope === null || signal.aborted ? "disabled" :
      conflict ? "conflict" : failed || stalled.size ? "failed" :
      preparing.size || queues.some(queue => queue.length) ? "pending" : reads ? "loading" : "synced"
    if (!refresh && snapshot.phase === phase && !!snapshot.requiresReopen === !!editConflict) return
    snapshot = { phase, refresh: snapshot.refresh + Number(refresh), ...(editConflict && { requiresReopen: true }) }
    listeners.forEach(listener => listener())
  }
  function isCurrent() {
    return !signal.aborted && scope !== null && host?.scopeKey() === scope
  }
  function context(): StorageRequest {
    if (scope === null || !isCurrent()) throw new DOMException("Storage scope changed", "AbortError")
    return { scope, signal, schemaVersion: 1 }
  }
  async function load<T>(read: (input: StorageRequest) => Promise<T>) {
    reads++
    publish()
    try {
      const result = await read(context())
      context()
      return result
    } catch (error) {
      if (isCurrent()) failed = true
      throw error
    } finally {
      reads--
      publish()
    }
  }

  // Serialize each collection independently. A lost acknowledgement must replay the exact same operation.
  function drain(queue: PendingBatch[]) {
    if (running.has(queue) || stalled.has(queue) || !queue.length) return
    const pump = async () => {
      while (queue.length && !signal.aborted) {
        const batch = queue[0]
        try {
          await batch.send()
          queue.shift()
          batch.resolve()
        } catch (error) {
          if (!isCurrent()) {
            queue.splice(0).forEach(item => item.reject(error))
            break
          }
          if (error instanceof StorageConflict) {
            conflict = true
            // Reject dependent writes, but still deliver edits to unrelated notes or chats.
            const blocked = new Set(batch.ids)
            for (const pending of queue.splice(0)) {
              if (pending.ids.some(id => blocked.has(id))) {
                pending.ids.forEach(id => blocked.add(id))
                pending.reject(error)
              } else queue.push(pending)
            }
            continue
          }
          stalled.add(queue)
          if (!batch.retainUntilRetry) batch.reject(error)
          break
        }
      }
    }
    running.set(queue, pump().finally(() => {
      running.delete(queue)
      publish()
      drain(queue)
    }))
  }
  function collection<T>(records: WorkbenchRecords<T> | undefined, draft = false): RecordClient<T> | undefined {
    if (!records) return
    const queue: PendingBatch[] = []
    queues.push(queue)
    const versions = new Map<string, { version: string | null; sequence: number }>()
    const acknowledged = new Map<string, { version: string | null; sequence: number }>()
    let sequence = 0
    function remember(id: string, record: StoredRecord<T> | null, order: number) {
      if (order >= (versions.get(id)?.sequence ?? 0)) versions.set(id, { version: record?.version ?? null, sequence: order })
    }
    return {
      // Activating a preview adopts its version until a successful write advances it.
      // Transient failures and rejected dependent writes must leave this base intact.
      setBase(id, version) {
        versions.set(id, { version, sequence: ++sequence })
      },
      async read(id, mode) {
        const order = ++sequence
        const record = await load(input => records.read({ ...input, id }))
        if (mode !== "preview") remember(id, record, order)
        return record
      },
      async list(query = {}, mode) {
        const order = ++sequence
        const page = await load(input => records.list({ ...input, ...query }))
        if (mode !== "preview") for (const item of page.items) remember(item.id, item, order)
        return page
      },
      history: (id, cursor) => load(input => records.history({ ...input, id, cursor })),
      async write(changes) {
        context()
        if (draft && editConflict) throw editConflict
        if (new Set(changes.map(change => change.id)).size !== changes.length)
          throw new Error("Record IDs must be unique within a write")
        const operationId = crypto.randomUUID()
        const queuedAt = sequence
        const snapshot = structuredClone(changes)
        const bases = snapshot.map(({ id }) => versions.get(id)?.version ?? null)
        let request: Parameters<typeof records.write>[0] | undefined
        let receipt: (StoredRecord<T> | null)[]
        return new Promise((resolve, reject) => {
          queue.push({
            ids: snapshot.map(change => change.id),
            async send() {
              const input = context()
              request ??= { ...input, operationId, changes: snapshot.map((change, index) => {
                // Only an earlier local write can advance a queued edit's base.
                const previous = acknowledged.get(change.id)
                const base = previous && previous.sequence > queuedAt ? previous.version : bases[index]
                return { ...change, expectedVersion: change.expectedVersion === undefined ? base : change.expectedVersion }
              }) }
              try {
                receipt = await records.write(request)
              } catch (error) {
                // Refreshing lists cannot rebase the local undo stack onto a competing head.
                if (draft && error instanceof StorageConflict && isCurrent()) editConflict = error
                throw error
              }
              context()
              if (receipt.length !== snapshot.length || snapshot.some(({ id, value }, index) =>
                value === null ? receipt[index] !== null : receipt[index]?.id !== id || !receipt[index]?.version))
                throw new Error("Incomplete storage acknowledgement")
              const order = ++sequence
              snapshot.forEach(({ id }, index) => {
                remember(id, receipt[index], order)
                acknowledged.set(id, { version: receipt[index]?.version ?? null, sequence: order })
              })
            },
            resolve: () => resolve(receipt),
            reject,
          })
          publish()
          drain(queue)
        })
      },
    }
  }
  async function flush() {
    context()
    while (running.size || preparing.size) {
      if (stalled.size || conflict) throw new Error("Pending storage changes")
      await Promise.race([...running.values(), ...preparing])
      context()
    }
    if (failed || stalled.size || conflict) throw new Error("Pending storage changes")
    if (host?.flush) await load(host.flush.bind(host))
    context()
  }
  const files = host.files
  const uploads: PendingBatch[] = []
  if (files) queues.push(uploads)
  return {
    scope, label: host.label, signal,
    edits: collection(host.edits, true),
    notes: collection(host.notes),
    buffers: collection(host.buffers),
    cartography: collection(host.cartography),
    upload: files && ((file, name) => new Promise<string>((resolve, reject) => {
      const request = { ...context(), file, name, operationId: crypto.randomUUID() }
      let ref: string
      uploads.push({
        ids: [request.operationId],
        // Keep the draft waiting for its reference instead of acknowledging an incomplete upload.
        retainUntilRetry: true,
        async send() {
          context()
          ref = await files.upload(request)
          context()
          if (!ref) throw new Error("Missing attachment reference")
        },
        resolve: () => resolve(ref),
        reject,
      })
      publish()
      drain(uploads)
    })),
    download: files && (ref => load(input => files.download({ ...input, ref }))),
    isCurrent,
    getSnapshot: () => snapshot,
    subscribe(notify) {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    defer(promise) {
      const job = promise.then(() => {}, () => { if (isCurrent()) failed = true }).finally(() => {
        preparing.delete(job)
        publish()
      })
      preparing.add(job)
      publish()
    },
    refresh() { publish(true) },
    async retry() {
      context()
      failed = false
      conflict = !!editConflict
      for (const queue of stalled) {
        stalled.delete(queue)
        drain(queue)
      }
      publish()
      try { await flush() } finally { if (isCurrent()) publish(true) }
    },
    flush,
    dispose() {
      if (signal.aborted) return
      controller.abort()
      for (const queue of queues) queue.splice(0).forEach(batch => batch.reject(signal.reason))
      listeners.clear()
      if (scope !== null) host?.dispose?.(scope)
    },
  }
}
