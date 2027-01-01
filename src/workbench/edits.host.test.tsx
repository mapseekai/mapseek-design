// @vitest-environment jsdom
import { act, fireEvent, waitFor, within } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import { mountDesignWorkbench, type WorkbenchDocumentHost, type WorkbenchHost } from "./index"
import type { WorkbenchEdit } from "./lib/workbench-edits"
import { createMemoryRecords } from "./lib/memory-records"

vi.mock("./components/MapMaplibreGl", () => ({ default: () => null }))

const initial = { version: 8 as const, id: "doc", name: "A", sources: {}, layers: [] }

async function open(edits: ReturnType<typeof createMemoryRecords<WorkbenchEdit>>, options: Partial<WorkbenchHost> = {}) {
  let app!: import("./components/App").App
  const root = document.createElement("div")
  document.body.append(root)
  const local = vi.fn()
  const host: WorkbenchHost = {
    ...options,
    storage: options.storage ?? { label: "测试", scopeKey: () => "user/project/map/doc", edits },
    document: {
      open: async (_change, _confirm, _style, context) => {
        context.open({ savedStyle: initial, savedVersion: "v1" })
        return { save: local, getLatestStyle: async () => initial }
      },
      save: vi.fn(async () => {}),
      ...options.document,
    },
    ui: {
      ...options.ui,
      toolbar: {
        primary: ({ editor }) => { app = editor; return null },
      },
    },
    rendering: { MapView: () => null }
  }
  let unmount!: () => void
  await act(async () => { unmount = mountDesignWorkbench(root, undefined, host) })
  return {
    app, root, local, host,
    change(name: string) { act(() => app.onStyleChanged({ ...initial, name })) },
    async flush() { await act(async () => app.storage?.flush()) },
    dispose() { act(() => unmount()); root.remove() },
  }
}

it("records each action atomically, reopens the dirty branch and restores a preview as a new revision", async () => {
  const edits = createMemoryRecords<WorkbenchEdit>()
  const write = vi.spyOn(edits, "write")
  const first = await open(edits)
  try {
    expect(write).not.toHaveBeenCalled()
    first.change("B")
    first.change("C")
    act(() => first.app.onUndo())
    act(() => first.app.onRedo())
    act(() => first.app.onUndo())
    first.change("C2")
    await first.flush()
    expect(write.mock.calls.map(([{ changes }]) => changes.map(item => item.value?.kind))).toEqual([
      ["revision", "revision", "head"],
      ...Array.from({ length: 5 }, () => ["revision", "head"]),
    ])
    expect(first.local).not.toHaveBeenCalled()
    expect(first.host.document?.save).not.toHaveBeenCalled()
  } finally {
    first.dispose()
  }

  const second = await open(edits)
  try {
    expect(second.app.savedStyle?.name).toBe("A")
    expect(second.app.state.mapStyle.name).toBe("C2")
    expect(second.app.hasUnsavedChanges()).toBe(true)
    expect(write).toHaveBeenCalledTimes(6)
    act(() => second.app.setMapTool("history"))
    const ui = within(second.root)
    const branch = await ui.findByRole("button", { name: /^C · Manual edit/ })
    fireEvent.click(branch)
    expect(second.app.state.historyPreview?.name).toBe("C")
    expect(second.app.getDesignSnapshot().style.name).toBe("C2")
    expect(write).toHaveBeenCalledTimes(6)
    fireEvent.click(ui.getByText("Restore as new draft"))
    const dialog = await within(document.body).findByRole("alertdialog")
    fireEvent.click(within(dialog).getByText("Restore"))
    await waitFor(() => expect(second.app.state.mapStyle.name).toBe("C"))
    await second.flush()
    expect(write.mock.calls.at(-1)?.[0].changes[0].value).toMatchObject({ kind: "revision", source: "restore" })
    expect(second.host.document?.save).not.toHaveBeenCalled()
  } finally {
    second.dispose()
  }
})

it("publishing C acknowledges that revision only, even when D syncs first", async () => {
  const edits = createMemoryRecords<WorkbenchEdit>()
  let publish!: (result: { version: string }) => void
  const publication = new Promise<{ version: string }>(resolve => { publish = resolve })
  const save = vi.fn<NonNullable<WorkbenchDocumentHost["save"]>>(() => publication)
  const first = await open(edits, { document: { save } })
  try {
    first.change("C")
    await first.flush()
    const revisionId = first.app.storage?.currentRevisionId
    let pending!: Promise<void>
    act(() => { pending = first.app.handleSaveStyle() })
    first.change("D")
    await first.flush()
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: "C" }), null,
      expect.objectContaining({ revisionId, savedVersion: "v1" }))
    publish({ version: "v2" })
    await act(async () => pending)
    await first.flush()
    expect(first.app.hasUnsavedChanges()).toBe(true)
    expect(first.app.savedStyle?.name).toBe("C")
    expect(first.app.state.mapStyle.name).toBe("D")
    expect((await first.app.storage?.edits?.read("head"))?.value).toMatchObject({
      dirty: true, savedRevisionId: revisionId, savedVersion: "v2", style: { name: "D" },
    })
    expect((await first.app.storage?.edits?.list({ group: "saves" }))?.items[0].value)
      .toMatchObject({ kind: "save", revisionId, savedVersion: "v2" })
  } finally {
    first.dispose()
  }
})

it("keeps both local and remote drafts after competing writes and rejects a stale explicit save", async () => {
  const edits = createMemoryRecords<WorkbenchEdit>()
  const first = await open(edits)
  const second = await open(edits)
  try {
    first.change("remote")
    await first.flush()
    second.change("local")
    await act(async () => { await expect(second.app.storage?.flush()).rejects.toThrow() })
    expect(second.app.storage?.getSnapshot().phase).toBe("conflict")
    await act(async () => { await expect(second.app.storage?.retry()).rejects.toThrow() })
    expect(second.app.storage?.getSnapshot().phase).toBe("conflict")
    await act(async () => second.app.handleSaveStyle())
    expect(second.host.document?.save).not.toHaveBeenCalled()
    expect(second.app.state.mapStyle.name).toBe("local")
    expect((await first.app.storage?.edits?.read("head"))?.value).toMatchObject({ style: { name: "remote" } })
  } finally {
    first.dispose()
    second.dispose()
  }
})

it("waits for the draft after a read failure and retries the original batch without duplicating revisions", async () => {
  const edits = createMemoryRecords<WorkbenchEdit>()
  const read = vi.spyOn(edits, "read").mockRejectedValueOnce(new Error("offline"))
  const write = vi.spyOn(edits, "write").mockRejectedValueOnce(new Error("offline"))
  const first = await open(edits)
  try {
    expect(first.app.state.loaded).toBe(false)
    expect(first.app.storage?.getSnapshot().phase).toBe("failed")
    expect(write).not.toHaveBeenCalled()
    await act(async () => first.app.storage?.retry())
    expect(read).toHaveBeenCalledTimes(2)
    expect(first.app.state.loaded).toBe(true)
    first.change("B")
    first.change("C")
    await act(async () => { await expect(first.app.storage?.flush()).rejects.toThrow() })
    await act(async () => first.app.storage?.retry())
    await first.flush()
    expect(write.mock.calls[0][0].operationId).toBe(write.mock.calls[1][0].operationId)
    expect((await first.app.storage?.edits?.list({ group: "revisions" }))?.items).toHaveLength(3)
    expect(first.host.document?.save).not.toHaveBeenCalled()
  } finally {
    first.dispose()
  }
})

it("ignores a delayed acknowledgement when the editor is revoked", async () => {
  const edits = createMemoryRecords<WorkbenchEdit>()
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  const first = await open(edits, { document: { save: () => pending, onSaved: vi.fn() } })
  try {
    first.change("B")
    await first.flush()
    let saving!: Promise<void>
    await act(async () => { saving = first.app.handleSaveStyle() })
    act(() => first.app.storage?.dispose())
    release()
    await act(async () => saving)
    expect(first.host.document?.onSaved).not.toHaveBeenCalled()
    expect(first.app.hasUnsavedChanges()).toBe(true)
  } finally {
    first.dispose()
  }
})

it("pages through remote history and can load an immutable revision by ID", async () => {
  const edits = createMemoryRecords<WorkbenchEdit>()
  const first = await open(edits)
  try {
    for (let index = 1; index <= 22; index++) first.change("map-" + index)
    await first.flush()
    act(() => first.app.setMapTool("history"))
    const ui = within(first.root)
    const more = await ui.findByText("Load more versions")
    expect(ui.queryByText("map-1 · Manual edit")).toBeNull()
    fireEvent.click(more)
    expect(await ui.findByText("map-1 · Manual edit")).toBeTruthy()
    const anchor = first.app.storage?.currentRevisionId
    expect(anchor).toBeDefined()
    const current = await first.app.storage?.edits?.read(String(anchor))
    expect(current?.value).toMatchObject({ kind: "revision", style: { name: "map-22" } })
  } finally {
    first.dispose()
  }
})

it("restores associations on recovery and undo without persisting the host object", async () => {
  const edits = createMemoryRecords<WorkbenchEdit>()
  const restore = vi.fn()
  const editAssociation: NonNullable<WorkbenchDocumentHost["editAssociation"]> = {
    capture: style => ({ link: "dataset-" + style.name }),
    restore,
  }
  const first = await open(edits, { document: { editAssociation } })
  try {
    first.change("B")
    first.change("C")
    act(() => first.app.onUndo())
    expect(restore).toHaveBeenLastCalledWith({ link: "dataset-B" })
    await first.flush()
  } finally {
    first.dispose()
  }
  restore.mockClear()
  const second = await open(edits, { document: { editAssociation } })
  try {
    expect(restore).toHaveBeenCalledWith({ link: "dataset-B" })
    expect(second.app.state.mapStyle.name).toBe("B")
  } finally {
    second.dispose()
  }
})

it("keeps an explicit save separate from a rejected batch and queued edits", async () => {
  const edits = createMemoryRecords<WorkbenchEdit>()
  vi.spyOn(edits, "write").mockRejectedValueOnce(new Error("offline"))
  const first = await open(edits)
  try {
    first.change("B")
    first.change("C")
    await act(async () => first.app.handleSaveStyle())
    expect(first.host.document?.save).not.toHaveBeenCalled()
    expect(first.app.savedStyle?.name).toBe("A")
    expect(first.app.state.mapStyle.name).toBe("C")
    await act(async () => first.app.storage?.retry())
    await first.flush()
    expect(first.host.document?.save).not.toHaveBeenCalled()
    await act(async () => first.app.handleSaveStyle())
    await first.flush()
    expect(first.host.document?.save).toHaveBeenCalledOnce()
    expect(first.app.hasUnsavedChanges()).toBe(false)
  } finally {
    first.dispose()
  }
})


it("rejects an unavailable managed edit scope before loading the document or a local draft", async () => {
  const edits = createMemoryRecords<WorkbenchEdit>()
  const read = vi.spyOn(edits, "read")
  const createStore = vi.fn<NonNullable<WorkbenchDocumentHost["open"]>>()
  const editor = await open(edits, {
    document: { open: createStore },
    storage: { label: "失效", scopeKey: () => null, edits },
    ui: { loadError: () => <div>需要重新打开文档</div> },
  })
  try {
    expect(createStore).not.toHaveBeenCalled()
    expect(read).not.toHaveBeenCalled()
    expect(within(editor.root).getByText("需要重新打开文档")).toBeTruthy()
  } finally {
    editor.dispose()
  }
})
