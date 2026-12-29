import { assert, expect, it, vi } from "vitest"
import { createMemoryRecords } from "./memory-records"
import {
  createStorageSession, StorageConflict, type WorkbenchStorage, type WorkbenchRecords, type RecordClient,
} from "./workbench-storage"

type Item = { kind: "sample"; text: string }
const edit = (text: string, id = "document") => ({ id, group: "work", value: { kind: "sample" as const, text } })

// Exercise the transport without depending on a particular editor record schema.
function client(records: WorkbenchRecords<Item>, scopeKey = () => "owner", options: Partial<WorkbenchStorage> = {}) {
  const session = createStorageSession({
    ...options, label: "Example", scopeKey, notes: records as unknown as WorkbenchStorage["notes"],
  })
  assert.isDefined(session)
  return { session, api: session.notes as unknown as RecordClient<Item> }
}

it("keeps every write in order, replays a lost acknowledgement once and flushes before leaving", async () => {
  const backend = createMemoryRecords<Item>()
  const write = vi.fn(backend.write).mockImplementationOnce(async request => {
    await backend.write(request)
    throw new Error("offline")
  })
  const flush = vi.fn(async () => {})
  const { api, session } = client({ ...backend, write }, undefined, { flush })
  const first = api.write([edit("B"), edit("sibling", "second")])
  const second = api.write([edit("C")])
  expect(session.getSnapshot().phase).toBe("pending")
  await expect(first).rejects.toThrow("offline")
  await expect(session.flush()).rejects.toThrow()
  expect(flush).not.toHaveBeenCalled()
  expect(session.getSnapshot().phase).toBe("failed")
  await session.retry()
  await second
  expect(write).toHaveBeenCalledTimes(3)
  expect(write.mock.calls[1][0]).toEqual(write.mock.calls[0][0])
  expect(write.mock.calls[2][0].operationId).not.toBe(write.mock.calls[0][0].operationId)
  expect(write.mock.calls[2][0].changes[0].expectedVersion).toBeTruthy()
  expect(flush).toHaveBeenCalledOnce()
  expect(session.getSnapshot()).toEqual({ phase: "synced", refresh: 1 })
  expect((await api.history("document")).items.map(item => item.value.text)).toEqual(["C", "B"])
  const page = await api.list({ group: "work", limit: 1 })
  expect(page.items[0].value.text).toBe("C")
  expect((await api.list({ group: "work", cursor: page.next })).items[0].value.text).toBe("sibling")
})

it("rejects a stale batch atomically and leaves its conflict available for a user decision", async () => {
  const records = createMemoryRecords<Item>()
  const a = client(records)
  const b = client(records)
  await a.api.write([edit("A")])
  await b.api.read("document")
  const [latest] = await a.api.write([edit("B")])
  await expect(b.api.write([edit("separate", "new"), edit("C")]))
    .rejects.toMatchObject({ latest })
  expect(b.session.getSnapshot().phase).toBe("conflict")
  await b.session.retry()
  expect(await b.api.read("new")).toBeNull()
  expect(await b.api.read("document")).toEqual(latest)
  await expect(b.api.write([{ ...edit("D"), expectedVersion: null }])).rejects.toBeInstanceOf(StorageConflict)
  await b.session.retry()
  assert.isNotNull(latest)
  await b.api.write([{ ...edit("D"), expectedVersion: latest.version }])
  await b.api.write([{ id: "document", value: null }])
  expect(await a.api.read("document")).toBeNull()
  expect((await a.api.history("document")).items).toHaveLength(3)
})

it("does not silently advance the base of a queued edit when a refresh observes another writer", async () => {
  const records = createMemoryRecords<Item>()
  const a = client(records)
  let release!: () => void
  const wait = new Promise<void>(resolve => { release = resolve })
  const b = client({ ...records, async write(request) { await wait; return records.write(request) } })
  await a.api.write([edit("A")])
  await b.api.list()
  const blocked = b.api.write([edit("first", "other")])
  const queued = b.api.write([edit("B")])
  await a.api.write([edit("C")])
  await b.api.list()
  release()
  await blocked
  await expect(queued).rejects.toBeInstanceOf(StorageConflict)
  expect((await a.api.read("document"))?.value.text).toBe("C")
})

it("ignores late results after account changes, aborts pending writes and never falls back on revoked access", async () => {
  let scope = "A"
  const records = createMemoryRecords<Item>()
  let release!: () => void
  const wait = new Promise<void>(resolve => { release = resolve })
  const dispose = vi.fn()
  const { api, session } = client({
    ...records,
    read: async input => { const result = await records.read(input); await wait; return result },
  }, () => scope, { dispose })
  await api.write([edit("A")])
  const read = api.read("document")
  scope = "B"
  release()
  await expect(read).rejects.toMatchObject({ name: "AbortError" })
  expect(await client(records, () => scope).api.read("document")).toBeNull()
  session.dispose()
  session.dispose()
  expect(dispose).toHaveBeenCalledExactlyOnceWith("A")
  expect(session.signal.aborted).toBe(true)
  const late = client({ ...records, write: () => new Promise(() => {}) })
  const pending = late.api.write([edit("never")])
  late.session.dispose()
  await expect(pending).rejects.toMatchObject({ name: "AbortError" })
  const revoked = createStorageSession({ label: "revoked", scopeKey: () => null, notes: createMemoryRecords() })
  assert.isDefined(revoked)
  assert.isDefined(revoked.notes)
  await expect(revoked.notes.list()).rejects.toMatchObject({ name: "AbortError" })
  expect(revoked.getSnapshot().phase).toBe("disabled")
})

it("surfaces failed reads and rejects a malformed receipt until the host confirms the complete operation", async () => {
  const backend = createMemoryRecords<Item>()
  const read = vi.fn(backend.read).mockRejectedValueOnce(new Error("offline"))
  const write = vi.fn(backend.write).mockResolvedValueOnce([])
  const { api, session } = client({ ...backend, read, write })
  await expect(api.read("document")).rejects.toThrow("offline")
  expect(session.getSnapshot().phase).toBe("failed")
  expect(write).not.toHaveBeenCalled()
  await session.retry()
  expect(await api.read("document")).toBeNull()
  await expect(api.write([edit("A")])).rejects.toThrow("Incomplete")
  await session.retry()
  expect((await api.read("document"))?.value.text).toBe("A")
})

it("waits for an uploaded reference and the queued record before signaling a completed flush", async () => {
  let complete!: () => void
  const upload = new Promise<void>(resolve => { complete = resolve })
  const flush = vi.fn(async () => {})
  const { session, api } = client(createMemoryRecords(), undefined, { flush })
  session.defer(upload.then(() => api.write([edit("ref")])))
  const leaving = session.flush()
  expect(flush).not.toHaveBeenCalled()
  complete()
  await leaving
  expect(flush).toHaveBeenCalledOnce()
  expect((await api.read("document"))?.value.text).toBe("ref")
})

it("sends an independent queued record even if a different record conflicts", async () => {
  const records = createMemoryRecords<Item>()
  const a = client(records)
  const b = client(records)
  await a.api.write([edit("first")])
  const stale = b.api.write([edit("stale")])
  const sibling = b.api.write([edit("separate", "other")])
  await expect(stale).rejects.toBeInstanceOf(StorageConflict)
  await expect(sibling).resolves.toMatchObject([{ id: "other" }])
  expect((await a.api.read("document"))?.value.text).toBe("first")
})
