// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { createMemoryRecords } from "../lib/memory-records"
import {
  readSubmittedNote, resolveSubmittedNotes, submitNote, type WorkbenchAnnotation,
} from "../lib/workbench-annotations"
import {
  createStorageSession, StorageConflict, WorkbenchStorageContext, type StorageSession, type WorkbenchRecords,
} from "../lib/workbench-storage"
import MapDesignTools, { type MapDesignHost } from "./MapDesignTools"

vi.mock("../lib/map-design-highlight", () => ({ useFeatureHighlight: vi.fn() }))

vi.mock("maplibre-gl", () => ({
  Marker: class {
    setLngLat() { return this }
    addTo() { return this }
    remove() {}
  },
}))

afterEach(cleanup)

function connect(notes: WorkbenchRecords<WorkbenchAnnotation>, scope = "user/project/map/document") {
  const storage = createStorageSession({ label: "协作空间", scopeKey: () => scope, notes })
  if (!storage?.notes) throw new Error("Expected note client")
  storage.currentRevisionId = "rev-12"
  return storage
}

function panel(storage: StorageSession, onError = vi.fn(), map: MapDesignHost["map"] = null) {
  const style = { id: "same", version: 8 as const, layers: [], sources: {} }
  const view = render(
    <WorkbenchStorageContext.Provider value={storage}>
      <MapDesignTools tab="notes" map={map} busy={false} ready
        noteKey={() => { throw new Error("unexpected browser key") }}
        readNotes={() => { throw new Error("unexpected browser read") }}
        getSnapshot={() => ({ style, revision: 12 })} apply={vi.fn()} onError={onError}
        onPickPreview={vi.fn()} history={[]} historyIndex={0} previewIndex={null}
        onPreview={vi.fn()} replace={vi.fn()} />
    </WorkbenchStorageContext.Provider>,
  )
  return { ...within(view.container), unmount: view.unmount, onError }
}

it("restores a draft on another device and submits the same ID atomically with version history", async () => {
  const backend = createMemoryRecords<WorkbenchAnnotation>()
  const a = connect(backend)
  const b = connect(backend)
  const first = panel(a)
  await waitFor(() => expect(first.getByText<HTMLButtonElement>("Add revision note").disabled).toBe(false))
  fireEvent.click(first.getByText("Add revision note"))
  fireEvent.change(first.getByLabelText("Remark content"), { target: { value: "跨设备" } })
  fireEvent.change(first.getByLabelText("Remark content"), { target: { value: "跨设备继续" } })
  fireEvent.click(first.getByText("Close"))
  await act(async () => a.flush())
  first.unmount()
  const [draft] = (await b.notes?.list({ group: "draft" }))?.items ?? []
  expect(draft.value.note).toMatchObject({ scope: "revision", revisionId: "rev-12", text: "跨设备继续" })
  expect(await readSubmittedNote(b, draft.value.note.id)).toBeNull()
  const second = panel(b)
  fireEvent.click(await second.findByText("Restore draft"))
  expect(second.getByLabelText<HTMLTextAreaElement>("Remark content").value).toBe("跨设备继续")
  fireEvent.click(second.getByText("Save remark"))
  await second.findByText("跨设备继续")
  expect(await a.notes?.read(draft.id)).toBeNull()
  expect(await readSubmittedNote(a, draft.value.note.id)).toMatchObject({
    version: expect.any(String), scope: "revision", resolved: false, revisionId: "rev-12",
  })
  fireEvent.click(second.getByText("Mark as resolved"))
  await second.findByText("Reopen")
  fireEvent.click(second.getByText("Edit history"))
  await second.findByText(/Resolved · 跨设备继续/)
  expect(await readSubmittedNote(connect(backend, "other"), draft.value.note.id)).toBeNull()
})

it("keeps concurrent additions and won't resolve a changed or deleted AI reference", async () => {
  const backend = createMemoryRecords<WorkbenchAnnotation>()
  const a = connect(backend)
  const b = connect(backend)
  const input = {
    id: "one", scope: "location" as const, target: { anchor: [0, 0] as [number, number] },
    createdAt: Date.now(), revisionId: "rev-12", resolved: false, text: "first",
  }
  const [one, two] = await Promise.all([submitNote(a, input), submitNote(b, { ...input, id: "two" })])
  const original = await readSubmittedNote(b, one.id)
  if (!original) throw new Error("Missing note")
  const edited = await submitNote(b, { ...original, text: "changed elsewhere" })
  await b.notes?.write([{ id: two.id, group: "note", expectedVersion: two.version, value: null }])
  await resolveSubmittedNotes(a, [one, two], vi.fn())
  expect(await readSubmittedNote(a, one.id)).toEqual(edited)
  expect(await readSubmittedNote(a, two.id)).toBeNull()
  await expect(submitNote(a, { ...one, text: "stale" })).rejects.toBeInstanceOf(StorageConflict)
  await resolveSubmittedNotes(b, [edited], vi.fn())
  expect(await readSubmittedNote(b, one.id)).toMatchObject({ text: "changed elsewhere", resolved: true })
})

it("retains the original version when restoring a draft after the submitted note changes", async () => {
  const backend = createMemoryRecords<WorkbenchAnnotation>()
  const a = connect(backend)
  const b = connect(backend)
  const note = await submitNote(a, {
    id: "doc", scope: "document", target: {}, text: "first", resolved: false, createdAt: 1, revisionId: "rev-12",
  })
  const panelA = panel(a)
  fireEvent.click(await panelA.findByText("Edit"))
  fireEvent.change(panelA.getByLabelText("Remark content"), { target: { value: "my draft" } })
  await act(async () => a.flush())
  panelA.unmount()
  const edited = await submitNote(b, { ...note, text: "new version" })
  const restored = panel(a)
  fireEvent.click(await restored.findByText("Restore draft"))
  fireEvent.click(restored.getByText("Save remark"))
  await waitFor(() => expect(restored.onError).toHaveBeenCalled())
  expect(restored.getByLabelText<HTMLTextAreaElement>("Remark content").value).toBe("my draft")
  expect(await readSubmittedNote(a, note.id)).toEqual(edited)
  expect((await a.notes?.list({ group: "draft" }))?.items[0].value.note.version).toBe(note.version)
})

it("keeps a failed read from becoming an empty editable list and recovers after retry", async () => {
  const backend = createMemoryRecords<WorkbenchAnnotation>()
  const write = vi.spyOn(backend, "write")
  vi.spyOn(backend, "list").mockRejectedValueOnce(new Error("offline"))
  const storage = connect(backend)
  const view = panel(storage)
  await waitFor(() => expect(view.onError).toHaveBeenCalled())
  expect(view.getByText<HTMLButtonElement>("Add document note").disabled).toBe(true)
  expect(write).not.toHaveBeenCalled()
  await act(async () => storage.retry())
  await waitFor(() => expect(view.getByText<HTMLButtonElement>("Add document note").disabled).toBe(false))
})

it("survives a lost spatial draft receipt, restores the coordinate and allows explicit discard", async () => {
  const backend = createMemoryRecords<WorkbenchAnnotation>()
  const write = backend.write
  const record = vi.spyOn(backend, "write").mockImplementationOnce(async input => {
    await write(input)
    throw new Error("lost receipt")
  })
  const a = connect(backend)
  const b = connect(backend)
  const canvas = document.createElement("canvas")
  const container = document.createElement("div")
  container.append(canvas)
  const click = vi.fn()
  const map = {
    getContainer: () => container,
    getCanvas: () => canvas,
    project: () => ({ x: 80, y: 90 }),
    easeTo: vi.fn(),
    on: (name: string, callback: (e: unknown) => void) => {
      if (name === "click") click.mockImplementation(() =>
        callback({ point: { x: 80, y: 90 }, lngLat: { lng: 121, lat: 31 } }))
    },
    off: vi.fn(),
    queryRenderedFeatures: () => [],
  } as unknown as MapDesignHost["map"]
  const first = panel(a, vi.fn(), map)
  await waitFor(() => expect(first.getByText<HTMLButtonElement>("Add document note").disabled).toBe(false))
  act(() => { click() })
  fireEvent.change(within(container).getByLabelText("Note content"), { target: { value: "位置草稿" } })
  await waitFor(() => expect(first.onError).toHaveBeenCalled())
  expect(within(container).getByLabelText<HTMLTextAreaElement>("Note content").value).toBe("位置草稿")
  await act(async () => a.retry())
  expect(record.mock.calls[0][0].operationId).toBe(record.mock.calls[1][0].operationId)
  first.unmount()
  const second = panel(b, vi.fn(), map)
  fireEvent.click(await second.findByText("Restore draft"))
  expect(within(container).getByLabelText<HTMLTextAreaElement>("Note content").value).toBe("位置草稿")
  expect(map?.easeTo).toHaveBeenCalledWith({ center: [121, 31] })
  fireEvent.click(within(container).getByText("Cancel"))
  fireEvent.click(await second.findByText("Discard draft"))
  await waitFor(() => expect(second.queryByText("Restore draft")).toBeNull())
  expect((await a.notes?.list())?.items).toEqual([])
})

it("ignores a delayed note page after revocation", async () => {
  let revoke = false
  const backend = createMemoryRecords<WorkbenchAnnotation>()
  const storage = createStorageSession({
    label: "Workspace", scopeKey: () => revoke ? null : "scope", notes: backend,
  })
  if (!storage) throw new Error("Missing storage")
  await submitNote(storage, { id: "old", scope: "document", target: {}, text: "private", resolved: false })
  let release: () => void = () => {}
  const delayed = new Promise<void>(resolve => { release = resolve })
  const list = backend.list
  vi.spyOn(backend, "list").mockImplementationOnce(async input => {
    const page = await list(input)
    await delayed
    return page
  })
  const view = panel(storage)
  await act(async () => {
    revoke = true
    storage.dispose()
    release()
    await delayed
  })
  expect(view.queryByText("private")).toBeNull()
  expect(view.onError).not.toHaveBeenCalled()
})
