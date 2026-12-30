// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeAll, expect, it, vi } from "vitest"
import i18n from "../i18n"
import { createMemoryRecords } from "../lib/memory-records"
import { createStorageSession, WorkbenchStorageContext, type WorkbenchRecords, type WorkbenchFiles } from "../lib/workbench-storage"
import { createCartographySession, emptyConversation } from "../lib/store/cartography-session"
import type { WorkbenchChat } from "../lib/workbench-chat"
import { ConfirmProvider } from "../ui/components/confirm-dialog"
import * as client from "../lib/ai-client"
import AICartographyPanel from "./AICartographyPanel"

beforeAll(async () => {
  await i18n.changeLanguage("en")
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const profile = { id: "gateway", name: "云端配图", model: "paint-v2" }
function device(cartography: WorkbenchRecords<WorkbenchChat>, online = true, files?: WorkbenchFiles) {
  let scope = "operator/project/style"
  const storage = createStorageSession({ scopeKey: () => scope, label: "云端历史", cartography, files })
  if (!storage) throw Error()
  const request = vi.fn()
  const session = createCartographySession({
    listModels: async () => online ? [profile] : [],
    request,
  }, storage)
  const show = () => render(
    <WorkbenchStorageContext.Provider value={storage}>
      <ConfirmProvider>
        <AICartographyPanel
          session={session}
          ready
          map={null}
          getSnapshot={() => ({ revision: 1, style: { id: "map", name: "街区", version: 8, sources: {}, layers: [] } })}
          apply={vi.fn()}
          onBusyChange={vi.fn()}
        />
      </ConfirmProvider>
    </WorkbenchStorageContext.Provider>,
  )
  if (!session.chats) throw Error()
  return { session, storage, show, request, chats: session.chats, revoke: () => { scope = "other" } }
}

it("restores a draft on a second device, sends once and keeps offline history read-only", async () => {
  const backend = createMemoryRecords<WorkbenchChat>()
  const first = device(backend)
  first.show()
  await screen.findByText(profile.name)
  fireEvent.click(screen.getByText("Night basemap"))
  const { chatId, prompt } = first.session.getState()
  const title = prompt.slice(0, 100).trim()
  expect(chatId).toBeTruthy()
  await first.storage.flush()
  cleanup()
  first.storage.dispose()
  const second = device(backend)
  const execute = vi.spyOn(client, "runCartography").mockImplementation(async options => {
    options.onReport?.({ status: "running", steps: [], reviews: [], ms: 0, reason: "private-provider-error" })
    options.onMessage("配图已完成")
  })
  second.show()
  await screen.findByText(profile.name)
  fireEvent.click(screen.getByLabelText("Chat history"))
  expect(screen.getByText("云端历史")).toBeTruthy()
  fireEvent.click(await screen.findByText(title))
  fireEvent.click(await screen.findByText("Restore draft"))
  expect(second.session.getState()).toMatchObject({ prompt, chatId, approval: "ask" })
  expect(execute).not.toHaveBeenCalled()
  fireEvent.click(screen.getByLabelText("Send"))
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(1), { timeout: 8000 })
  await screen.findByLabelText("Send")
  await second.storage.flush()
  const entries = await second.storage.cartography?.list({ group: chatId })
  expect(entries?.items.filter(i => i.value.kind === "message")).toHaveLength(2)
  expect(entries?.items.some(i => i.value.kind === "composer")).toBe(false)
  expect(entries?.items.find(i => i.value.kind === "run")?.value).toMatchObject({ status: "done", model: profile.model })
  expect(JSON.stringify(entries)).not.toMatch(/private-provider-error|apiKey|approval|transport|endpoint/)
  cleanup()
  second.storage.dispose()
  const offline = device(backend, false)
  offline.show()
  fireEvent.click(screen.getByLabelText("Chat history"))
  fireEvent.click(await screen.findByText(title))
  expect(await screen.findByText("配图已完成")).toBeTruthy()
  expect(screen.queryByText("Continue conversation")).toBeNull()
  expect(offline.request).not.toHaveBeenCalled()
  expect(execute).toHaveBeenCalledOnce()
}, 15000)

it("keeps a failed draft through retry and checks the opened version across devices, deletion and scope changes", async () => {
  const backend = createMemoryRecords<WorkbenchChat>()
  const write = vi.spyOn(backend, "write").mockRejectedValueOnce(Error("offline"))
  const a = device(backend)
  const b = device(backend)
  a.session.setState({ prompt: "第一次输入" })
  await expect(a.storage.flush()).rejects.toThrow()
  a.session.setState({ prompt: "第二次输入" })
  await a.storage.retry()
  expect(write.mock.calls[0][0].operationId).toEqual(write.mock.calls[1][0].operationId)
  const [header] = (await b.chats.list()).items
  const saved = await b.chats.open(header, 1)
  expect(saved.prompt).toBe("第二次输入")
  b.session.setState(saved)
  a.session.setState({ prompt: "A 端" })
  await a.storage.flush()
  b.session.setState({ prompt: "B 端" })
  await expect(b.storage.flush()).rejects.toThrow()
  expect(b.session.getState().prompt).toBe("B 端")
  expect(b.storage.getSnapshot().phase).toBe("conflict")
  const [fresh] = (await a.chats.list()).items
  expect((await a.chats.open(fresh, 1)).prompt).toBe("A 端")
  await a.chats.remove(fresh)
  expect((await a.chats.list()).items).toEqual([])
  const reading = a.chats.list()
  a.revoke()
  await expect(reading).rejects.toThrow()
  expect(a.request).not.toHaveBeenCalled()
})

it("paginates and preserves interrupted turns, user decisions and attachment references without replay", async () => {
  const backend = createMemoryRecords<WorkbenchChat>()
  const a = device(backend)
  const upload = vi.fn(async () => "file-ref")
  a.storage.upload = upload
  a.session.setState({ profiles: [{ ...profile, apiKey: "secret", protocol: "openai", endpoint: "private", requiresKey: false }] })
  for (let i = 0; i < 20; i++) {
    a.session.setState({ prompt: "草稿 " + i })
    a.session.setState(emptyConversation)
  }
  a.session.setState({ prompt: "新任务", references: [{ name: "colors.txt", text: "private-ref" }] })
  const state = a.session.getState()
  if (!state.chatId) throw Error()
  const active = a.chats.start(state.chatId, state.profiles[0], state, 9, ["streets"])
  active.decide("截图", false)
  active.update("waiting", [{ role: "user", content: "新任务" }])
  const fresh = device(backend)
  await waitFor(async () => {
    await a.storage.flush()
    expect((await fresh.chats.list()).items[0].value.status).toBe("waiting")
  })
  const page = await fresh.chats.list()
  expect(page.next).toBeTruthy()
  expect((await fresh.chats.list(page.next)).items).toHaveLength(1)
  const chat = await fresh.chats.open(page.items[0], 5)
  expect(chat.messages).toHaveLength(1)
  expect(chat.runs[0].decisions).toEqual([{ subject: "截图", accepted: false }])
  const data = JSON.stringify((await fresh.storage.cartography?.list({ group: state.chatId }))?.items)
  expect(data).toContain("file-ref")
  expect(data).not.toMatch(/private-ref|private|secret|approval/)
  expect(upload).toHaveBeenCalledOnce()
  expect(fresh.request).not.toHaveBeenCalled()
})

it("flushes an in-flight file upload, restores a permitted draft pick, and flags inaccessible or stale references", async () => {
  const backend = createMemoryRecords<WorkbenchChat>()
  const a = device(backend)
  const b = device(backend)
  let finish!: (value: string) => void
  a.storage.upload = vi.fn(() => new Promise<string>(resolve => { finish = resolve }))
  a.storage.currentRevisionId = "v9"
  b.storage.currentRevisionId = "v9"
  const picked = {
    revision: 1,
    scope: "layer" as const,
    target: { layerId: "roads", sourceId: "data", properties: {}, anchor: [0, 0] as [number, number], geometryType: "LineString" },
  }
  a.session.setState({
    prompt: "标注", picked, references: [{ name: "note.txt", text: "private body" }],
    notes: [{ id: "n", version: "old", scope: "location", text: "private-note", target: { anchor: [0, 0] }, resolved: false }],
  })
  const flushing = a.storage.flush()
  finish("reference")
  await flushing
  const [header] = (await b.chats.list()).items
  const data = JSON.stringify(await b.storage.cartography?.list({ group: header.id }))
  expect(data).not.toMatch(/private body|private-note/)
  expect(data).toContain("reference")
  b.storage.download = vi.fn(async () => ({ size: 5, text: async () => "hello" }) as Blob)
  const restored = await b.chats.open(header, 4)
  expect(restored.references).toEqual([{ name: "note.txt", text: "hello" }])
  expect(restored.picked).toMatchObject({ scope: "layer", revision: 4 })
  expect(restored.notes).toEqual([])
  expect(restored.invalid).toHaveLength(1)
  b.storage.currentRevisionId = "v10"
  b.storage.download = async () => { throw Error("access denied") }
  const stale = await b.chats.open(header, 5)
  expect(stale.invalid).toContain("note.txt")
  expect(stale.picked).toBeUndefined()
  expect(stale.references).toHaveLength(0)
  expect(stale.prompt).toBe("标注")
  a.storage.currentRevisionId = "v10"
  a.session.setState({ prompt: "版本已变更" })
  await a.storage.flush()
  const [edited] = (await b.chats.list()).items
  expect((await b.chats.open(edited, 6)).picked).toBeUndefined()
})

it.each([false, true])("keeps private edits and never recreates a deleted conversation (offline first: %s)", async offline => {
  const backend = createMemoryRecords<WorkbenchChat>()
  const a = device(backend)
  const b = device(backend)
  a.session.setState({ prompt: "旧草稿" })
  await a.storage.flush()
  const [header] = (await b.chats.list()).items
  const loaded = await b.chats.open(header, 1)
  b.session.setState(loaded)
  await a.chats.remove(header)
  if (offline) vi.spyOn(backend, "write").mockRejectedValueOnce(Error("offline"))
  b.session.setState({ prompt: "保留" })
  b.session.setState({ prompt: "保留输入" })
  await expect(b.storage.flush()).rejects.toThrow()
  if (offline) await expect(b.storage.retry()).rejects.toThrow()
  await b.storage.retry()
  expect(b.session.getState().prompt).toBe("保留输入")
  expect((await b.chats.list()).items).toEqual([])
  b.session.setState({ prompt: "继续输入" })
  await expect(b.storage.flush()).rejects.toThrow()
  expect((await a.chats.list()).items).toEqual([])
})

it("keeps the active draft's base when previewing newer input and syncs unrelated drafts after a conflict", async () => {
  const backend = createMemoryRecords<WorkbenchChat>()
  const a = device(backend)
  const b = device(backend)
  a.session.setState({ prompt: "first" })
  await a.storage.flush()
  const [header] = (await b.chats.list()).items
  b.session.setState(await b.chats.open(header, 1))
  b.session.setState({ prompt: "remote" })
  await b.storage.flush()
  const [updated] = (await a.chats.list()).items
  expect((await a.chats.open(updated, 1, true)).prompt).toBe("remote")
  a.session.setState({ prompt: "local" })
  a.session.setState(emptyConversation)
  a.session.setState({ prompt: "separate" })
  await expect(a.storage.flush()).rejects.toThrow()
  await a.storage.retry()
  expect((await b.chats.list()).items.map(item => item.value.title)).toEqual(["separate", "remote"])
})

it("retries the same upload before making a composer durable after a lost upload receipt", async () => {
  const backend = createMemoryRecords<WorkbenchChat>()
  const upload = vi.fn<WorkbenchFiles["upload"]>().mockRejectedValueOnce(Error("offline")).mockResolvedValue("ref")
  const a = device(backend, true, { upload, download: vi.fn() })
  a.session.setState({ prompt: "reference", references: [{ name: "points.txt", text: "river" }] })
  await expect(a.storage.flush()).rejects.toThrow()
  await a.storage.retry()
  expect(upload).toHaveBeenCalledTimes(2)
  expect(upload.mock.calls[0][0].operationId).toBe(upload.mock.calls[1][0].operationId)
  const b = device(backend)
  b.storage.download = vi.fn(async () => ({ size: 5, text: async () => "river" }) as Blob)
  const [header] = (await b.chats.list()).items
  expect((await b.chats.open(header, 2)).references).toEqual([{ name: "points.txt", text: "river" }])
  expect(a.request).not.toHaveBeenCalled()
})

it("advances the restored composer base only after a successful retry", async () => {
  const backend = createMemoryRecords<WorkbenchChat>()
  const a = device(backend)
  const b = device(backend)
  a.session.setState({ prompt: "initial" })
  await a.storage.flush()
  const [header] = (await b.chats.list()).items
  b.session.setState(await b.chats.open(header, 1))
  vi.spyOn(backend, "write").mockRejectedValueOnce(Error("offline"))
  b.session.setState({ prompt: "first" })
  await expect(b.storage.flush()).rejects.toThrow()
  b.session.setState({ prompt: "second" })
  await b.storage.retry()
  b.session.setState({ prompt: "third" })
  await b.storage.flush()
  const page = await a.chats.list()
  expect(page.items).toHaveLength(1)
  expect((await a.chats.open(page.items[0], 1)).prompt).toBe("third")
})
