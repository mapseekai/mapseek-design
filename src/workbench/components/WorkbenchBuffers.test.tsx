// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { createEditorUiStore, EditorUiContext } from "../lib/store/editor-ui-store"
import type { WorkbenchBuffer } from "../lib/workbench-buffers"
import { createMemoryRecords } from "../lib/memory-records"
import { WorkbenchStorageContext, createStorageSession } from "../lib/workbench-storage"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
import { maplibreStyleSpec as latest } from "../../index"
import { BufferRecovery, BufferTarget, WorkbenchBuffers } from "./WorkbenchBuffers"
import ExpressionProperty from "./_ExpressionProperty"
import InputJson from "./InputJson"

afterEach(cleanup)

const initial = { version: 8, sources: {}, layers: [] }
function fixture(buffers = createMemoryRecords<WorkbenchBuffer>(), scope = "alice/project/doc") {
  const ui = createEditorUiStore()
  const session = createStorageSession({ label: "fake", scopeKey: () => scope, buffers })
  if (!session?.buffers) throw new Error("Expected buffer session")
  const commit = vi.fn()
  function tree(field: "style" | "expression" | "closed", layer = "a") {
    return (
      <EditorUiContext value={ui}>
        <WorkbenchStorageContext value={session}>
          <WorkbenchBuffers>
            <BufferRecovery />
            {field === "style" && <InputJson lintType="style" value={initial} onChange={commit} />}
            {field === "expression" && (
              <BufferTarget value={["layer", layer]}>
                <ExpressionProperty
                  fieldName="hillshade-exaggeration" fieldType="paint"
                  fieldSpec={latest.paint_hillshade["hillshade-exaggeration"]}
                  value={["interpolate", ["linear"], ["zoom"], 12, 0.5, 17, 0.3]}
                  onChange={commit}
                />
              </BufferTarget>
            )}
          </WorkbenchBuffers>
        </WorkbenchStorageContext>
      </EditorUiContext>
    )
  }
  return { ui, tree, session, commit }
}

async function replace(text: string) {
  const editor = await waitForJsonEditor()
  await act(async () => editor.dispatch({
    changes: { from: 0, to: editor.state.doc.length, insert: text },
  }))
}

it("keeps invalid text across panel close and device changes, then clears on correction", async () => {
  const records = createMemoryRecords<WorkbenchBuffer>()
  const first = fixture(records)
  const view = render(first.tree("style"))
  expect(Object.keys(first.ui.getState().draftErrors)).not.toHaveLength(0)
  await replace("{")
  const text = '{ "version":8, "name": "unfinished",'
  await replace(text)
  view.rerender(first.tree("closed"))
  await act(() => first.session.flush())
  expect(first.commit).not.toHaveBeenCalled()
  expect(Object.keys(first.ui.getState().draftErrors)).not.toHaveLength(0)
  expect((await first.session.buffers?.list({ group: "invalid" }))?.items.map(item => item.value.text))
    .toEqual([text])
  view.unmount()
  first.session.dispose()

  const second = fixture(records)
  const device = render(second.tree("closed"))
  await device.findByDisplayValue(text)
  expect(Object.keys(second.ui.getState().draftErrors)).not.toHaveLength(0)
  device.rerender(second.tree("style"))
  expect((await waitForJsonEditor()).state.doc.toString()).toBe(text)
  expect(second.commit).not.toHaveBeenCalled()
  const fixed = { ...initial, name: "corrected" }
  await replace(JSON.stringify(fixed))
  await act(() => second.session.flush())
  expect(second.commit).toHaveBeenCalledExactlyOnceWith(fixed)
  expect(second.ui.getState().draftErrors).toEqual({})
  expect((await second.session.buffers?.list())?.items).toEqual([])
})

it("restores an invalid property form for its own layer and discards without applying", async () => {
  const { tree, session, commit, ui } = fixture()
  const view = render(tree("expression"))
  const threshold = () => view.getByRole("textbox", { name: "Threshold 2" }) as HTMLInputElement
  await view.findByRole("textbox", { name: "Threshold 2" })
  fireEvent.change(threshold(), { target: { value: "10" } })
  await act(() => session.flush())
  view.rerender(tree("expression", "b"))
  expect(threshold().value).toBe("17")
  view.rerender(tree("expression"))
  expect(threshold().value).toBe("10")
  expect(commit).not.toHaveBeenCalled()
  fireEvent.click(view.getByText("Discard unfinished edit"))
  await act(() => session.flush())
  expect(threshold().value).toBe("17")
  expect(ui.getState().draftErrors).toEqual({})
  expect((await session.buffers?.list())?.items).toEqual([])
  expect(commit).not.toHaveBeenCalled()
})

it("keeps local and competing text on conflict until the user explicitly reloads", async () => {
  const records = createMemoryRecords<WorkbenchBuffer>()
  const { tree, session, ui } = fixture(records)
  const first = render(tree("style"))
  await waitForJsonEditor()
  const peer = fixture(records)
  await peer.session.buffers?.write([{
    id: '["style"]', group: "invalid", expectedVersion: null,
    value: { kind: "style", target: [], text: "{remote" },
  }])
  await replace("{local")
  await waitFor(() => expect(session.getSnapshot().phase).toBe("conflict"))
  expect((await waitForJsonEditor()).state.doc.toString()).toBe("{local")
  expect((await peer.session.buffers?.read('["style"]'))?.value.text).toBe("{remote")
  fireEvent.click(first.getByText("Discard local input and load latest version"))
  await first.findByDisplayValue("{remote")
  expect((await waitForJsonEditor()).state.doc.toString()).toBe("{remote")
  expect(Object.keys(ui.getState().draftErrors)).not.toHaveLength(0)
})

it("replays the same delete after a lost acknowledgement without resurrecting text", async () => {
  const records = createMemoryRecords<WorkbenchBuffer>()
  const send = records.write
  const write = vi.spyOn(records, "write")
  const { session, tree, ui } = fixture(records)
  render(tree("style"))
  await replace("{bad")
  await act(() => session.flush())
  write.mockImplementationOnce(async request => {
    await send(request)
    throw new Error("lost acknowledgement")
  })
  await replace(JSON.stringify(initial))
  await waitFor(() => expect(session.getSnapshot().phase).toBe("failed"))
  expect(Object.keys(ui.getState().draftErrors)).not.toHaveLength(0)
  await act(() => session.retry())
  await waitFor(() => expect(ui.getState().draftErrors).toEqual({}))
  expect(write.mock.calls[1][0].operationId).toBe(write.mock.calls[2][0].operationId)
  expect((await session.buffers?.list())?.items).toEqual([])
})

it("ignores a late page from an obsolete scope and checks all pages before permitting save", async () => {
  const records = createMemoryRecords<WorkbenchBuffer>()
  const first = fixture(records)
  const peer = fixture(records, "bob/project/doc")
  const list = records.list
  let release: (() => void) | undefined
  const blocked = new Promise<void>(resolve => { release = resolve })
  vi.spyOn(records, "list").mockImplementationOnce(async input => {
    const page = await list(input)
    await blocked
    return page
  })
  await peer.session.buffers?.write(Array.from({ length: 21 }, (_, i) => ({
    id: JSON.stringify(["layer", String(i)]), group: "invalid", expectedVersion: null,
    value: { kind: "layer" as const, target: [String(i)], text: "{draft" + i },
  })))
  const view = render(first.tree("style"))
  expect(Object.keys(first.ui.getState().draftErrors)).not.toHaveLength(0)
  view.unmount()
  first.session.dispose()
  const other = render(peer.tree("closed"))
  await other.findByDisplayValue("{draft0")
  await act(async () => release?.())
  expect(first.ui.getState().draftErrors).toEqual({})
  expect(other.getAllByRole("textbox", { hidden: true })).toHaveLength(21)
  expect(Object.keys(peer.ui.getState().draftErrors)).not.toHaveLength(0)
})

it("keeps the gate closed when the initial read fails and retries without seeding data", async () => {
  const records = createMemoryRecords<WorkbenchBuffer>()
  const list = vi.spyOn(records, "list").mockRejectedValueOnce(new Error("offline"))
  const write = vi.spyOn(records, "write")
  const { session, tree, ui } = fixture(records)
  render(tree("style"))
  await waitFor(() => expect(session.getSnapshot().phase).toBe("failed"))
  expect(Object.keys(ui.getState().draftErrors)).not.toHaveLength(0)
  await act(() => session.retry())
  await waitForJsonEditor()
  expect(list).toHaveBeenCalledTimes(2)
  expect(write).not.toHaveBeenCalled()
  expect(ui.getState().draftErrors).toEqual({})
})
