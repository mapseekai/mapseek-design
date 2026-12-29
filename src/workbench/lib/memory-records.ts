import { StorageConflict, type WorkbenchRecords, type StoredRecord, type StorageRequest } from "./workbench-storage"

// In-memory reference host. Share one instance per collection across mounted clients.
export function createMemoryRecords<T>(): WorkbenchRecords<T> {
  type Entry = { group?: string; record: StoredRecord<T> }
  const scopes = new Map<string, {
    current: Map<string, Entry>
    history: Map<string, StoredRecord<T>[]>
    receipts: Map<string, (StoredRecord<T> | null)[]>
  }>()
  function open({ scope, signal }: StorageRequest) {
    signal.throwIfAborted()
    let state = scopes.get(scope)
    if (!state) {
      state = { current: new Map(), history: new Map(), receipts: new Map() }
      scopes.set(scope, state)
    }
    return state
  }
  function page(items: StoredRecord<T>[], cursor?: string, limit = 20) {
    const start = Number(cursor ?? 0)
    const end = start + limit
    return { items: structuredClone(items.slice(start, end)), next: end < items.length ? String(end) : undefined }
  }
  return {
    async read(input) {
      return structuredClone(open(input).current.get(input.id)?.record ?? null)
    },
    async list(input) {
      const entries = Array.from(open(input).current.values()).reverse()
      return page(entries.filter(entry => input.group === undefined || entry.group === input.group)
        .map(entry => entry.record), input.cursor, input.limit)
    },
    async history(input) {
      return page(open(input).history.get(input.id) ?? [], input.cursor)
    },
    async write(input) {
      const { current, history, receipts } = open(input)
      const replay = receipts.get(input.operationId)
      if (replay) return structuredClone(replay)
      const changes = structuredClone(input.changes)
      for (const change of changes) {
        const previous = current.get(change.id)?.record ?? null
        if ((previous?.version ?? null) !== change.expectedVersion) throw new StorageConflict(structuredClone(previous))
      }
      const results = changes.map(({ id, group, value }) => {
        const previous = current.get(id)
        current.delete(id)
        if (value === null) return null
        const record = { id, value, version: crypto.randomUUID(), updatedAt: Date.now() }
        current.set(id, { group: group ?? previous?.group, record })
        const versions = history.get(id) ?? []
        versions.unshift(record)
        history.set(id, versions)
        return record
      })
      receipts.set(input.operationId, results)
      return structuredClone(results)
    },
  }
}
