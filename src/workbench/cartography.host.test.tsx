// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, assert, expect, it, vi } from "vitest"
import { mountDesignWorkbench, type WorkbenchCartography, type WorkbenchHost, type MapNote } from "./index"

vi.mock("./components/MapMaplibreGl", () => ({ default: () => null }))

const model = { id: "host", name: "云端制图", model: "map-1", imageInput: false }
const style = { version: 8 as const, id: "district", sources: {}, layers: [{ id: "land", type: "background" as const }] }
const mounted: (() => void)[] = []
afterEach(() => {
  mounted.splice(0).forEach(dispose => dispose())
  vi.restoreAllMocks()
})

async function mount(service: Partial<WorkbenchCartography> = {}) {
  const root = document.createElement("div")
  document.body.append(root)
  let scope = "a"
  let notify!: () => void
  const note: MapNote = { id: "n", text: "第一处批注", scope: "location", target: { anchor: [0, 0] }, resolved: false }
  let editor!: Parameters<NonNullable<WorkbenchHost["actions"]>>[0]
  const host: WorkbenchHost = {
    actions(app) { editor = app; return <span /> },
    createStore: async changed => {
      changed(style, { initialLoad: true, save: false })
      return { save: vi.fn(), getLatestStyle: async () => style }
    },
    save: vi.fn(),
    MapView: () => <div data-host-map="" />,
    assistant: vi.fn(() => <div>旧助手</div>),
    toolsLabel: "旧工具",
    onPrompt: vi.fn(),
    notes: { noteKey: () => "project-notes", readNotes: () => [note] },
    subscribe(listener) {
      notify = listener
      return vi.fn()
    },
    cartography: {
      scopeKey: () => scope,
      listModels: async () => [model],
      request: vi.fn(),
      ...service,
    },
  }
  let stop!: () => void
  await act(async () => { stop = mountDesignWorkbench(root, style, host) })
  mounted.push(() => { act(stop); root.remove() })
  const ui = within(root)
  const open = () => fireEvent.click(ui.getByLabelText("AI 配图"))
  const close = () => fireEvent.click(ui.getByLabelText("关闭地图工具"))
  const change = (key: string) => act(() => { scope = key; notify() })
  return { ui, open, close, host, change, root, editor }
}

it("uses one native panel and retries failed or empty lists through the host settings", async () => {
  const listModels = vi.fn<WorkbenchCartography["listModels"]>()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce([])
    .mockResolvedValue([model])
  const openSettings = vi.fn()
  const { ui, open, close, host, root } = await mount({ listModels, openSettings })
  const map = root.querySelector("[data-host-map]")
  expect(map).toBeTruthy()
  expect(host.assistant).not.toHaveBeenCalled()
  expect(ui.queryByText("旧工具")).toBeNull()
  open()
  fireEvent.click(await ui.findByText("加载模型失败，重试", {}, { timeout: 8000 }))
  expect(await ui.findByText("暂无模型，刷新")).toBeTruthy()
  fireEvent.click(ui.getByText("管理模型"))
  expect(openSettings).toHaveBeenCalledOnce()
  await ui.findByText(model.name)
  expect(ui.queryByLabelText("添加图片")).toBeNull()
  expect(ui.queryByLabelText("截取地图")).toBeNull()
  expect(ui.queryByLabelText("历史对话")).toBeNull()
  fireEvent.click(ui.getByText("夜间底图"))
  close()
  open()
  await ui.findByText(model.name)
  expect(ui.getByLabelText("配图要求").textContent).toContain("夜间")
  expect(root.querySelector("[data-host-map]")).toBe(map)
  expect(host.onPrompt).not.toHaveBeenCalled()
})

function stream() {
  let writer!: ReadableStreamDefaultController<Uint8Array>
  const response = new Response(new ReadableStream({ start(controller) { writer = controller } }),
    { headers: { "content-type": "text/event-stream" } })
  return {
    response,
    send(content: string, end = false) {
      const frame = { choices: [{ index: 0, delta: { content }, finish_reason: end ? "stop" : null }] }
      writer.enqueue(new TextEncoder().encode("data: " + JSON.stringify(frame) + "\n\n"))
      if (end) writer.close()
    },
  }
}

it("streams via the selected host model, persists only to its history and cancels on stop", async () => {
  const first = stream()
  const request = vi.fn<WorkbenchCartography["request"]>().mockResolvedValueOnce(first.response)
    .mockImplementationOnce(({ signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason))
    }))
  const history = { saveChat: vi.fn(), readChats: vi.fn(() => []), deleteChat: vi.fn() }
  const read = vi.spyOn(Storage.prototype, "getItem")
  const write = vi.spyOn(Storage.prototype, "setItem")
  const remove = vi.spyOn(Storage.prototype, "removeItem")
  const { ui, open } = await mount({ request, history })
  open()
  await ui.findByText(model.name, {}, { timeout: 8000 })
  fireEvent.click(ui.getByText("夜间底图"))
  fireEvent.click(ui.getByLabelText("发送"))
  first.send("正在绘制快速路")
  expect(await ui.findByText("正在绘制快速路", {}, { timeout: 8000 })).toBeTruthy()
  expect(ui.getByLabelText("停止")).toBeTruthy()
  expect(request.mock.calls[0][0]).toMatchObject({ model, body: { stream: true, model: "map-1" } })
  first.send("完成", true)
  await ui.findByLabelText("发送")
  expect(history.saveChat).toHaveBeenCalledWith(model.id, style.id, expect.any(String),
    expect.arrayContaining([expect.objectContaining({ content: "正在绘制快速路完成" })]))
  fireEvent.click(ui.getByLabelText("历史对话"))
  expect(history.readChats).toHaveBeenCalledWith(model.id, style.id)
  fireEvent.click(ui.getByLabelText("返回对话"))
  fireEvent.click(ui.getByText("新对话"))
  fireEvent.click(ui.getByText("自然配色"))
  fireEvent.click(ui.getByLabelText("发送"))
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2))
  fireEvent.click(ui.getByLabelText("停止"))
  expect(request.mock.calls[1][0].signal.aborted).toBe(true)
  await ui.findByLabelText("发送")
  for (const spy of [read, write, remove])
    expect(spy.mock.calls.map(([key]) => key).filter(key => /^mapseek:(ai-profiles|chat)/.test(key))).toEqual([])
})

it("discards old requests, pending lists, drafts and attached notes across scopes", async () => {
  let finish!: (r: Response) => void
  const request = vi.fn<WorkbenchCartography["request"]>(() => new Promise(resolve => { finish = resolve }))
  let resolveList!: (value: typeof model[]) => void
  const listModels = vi.fn<WorkbenchCartography["listModels"]>().mockResolvedValueOnce([model])
    .mockImplementationOnce(() => new Promise(resolve => { resolveList = resolve }))
    .mockResolvedValue([{ ...model, name: "新工作区" }])
  const history = { saveChat: vi.fn(), readChats: vi.fn(() => []), deleteChat: vi.fn() }
  const { ui, open, change, host } = await mount({ request, listModels, history })
  open()
  await ui.findByText(model.name, {}, { timeout: 8000 })
  fireEvent.click(ui.getByText("夜间底图"))
  fireEvent.click(ui.getByLabelText("发送"))
  await waitFor(() => expect(request).toHaveBeenCalledOnce(), { timeout: 2500 })
  change("b")
  expect(request.mock.calls[0][0].signal.aborted).toBe(true)
  expect(ui.queryByRole("log")).toBeNull()
  expect(ui.getByText("正在加载模型…")).toBeTruthy()
  change("c")
  expect(listModels.mock.calls[1][0].aborted).toBe(true)
  await ui.findByText("新工作区")
  await act(async () => {
    resolveList([model])
    finish(Response.json({ choices: [{ message: { content: "旧工作区回答" }, finish_reason: "stop" }] }))
  })
  expect(ui.queryByText(model.name)).toBeNull()
  expect(ui.queryByText("旧工作区回答")).toBeNull()
  expect(history.saveChat).not.toHaveBeenCalled()
  fireEvent.click(ui.getByLabelText("批注历史"))
  fireEvent.click(await ui.findByLabelText("选择批注 1", {}, { timeout: 2500 }))
  fireEvent.click(ui.getByText(/将所选批注加入对话/))
  expect(await ui.findByText(/批注 · 第一处批注/)).toBeTruthy()
  expect(host.onPrompt).not.toHaveBeenCalled()
  fireEvent.click(ui.getByText("夜间底图"))
  fireEvent.keyDown(ui.getByLabelText("授权方式：请求批准"), { key: "ArrowDown" })
  fireEvent.click(await screen.findByRole("menuitemradio", { name: /帮我批准/ }))
  expect(ui.getByLabelText("授权方式：帮我批准")).toBeTruthy()
  change("a")
  await ui.findByText("新工作区")
  expect(ui.queryByText(/批注 · 第一处批注/)).toBeNull()
  expect(ui.getByLabelText("配图要求").textContent).not.toContain("夜间")
  expect(ui.getByLabelText("授权方式：请求批准")).toBeTruthy()
})

it("surfaces host request failures and accepts a subsequent turn without browser profiles or chat history", async () => {
  const request = vi.fn<WorkbenchCartography["request"]>()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: "已收到新请求" }, finish_reason: "stop" }] }))
  const write = vi.spyOn(Storage.prototype, "setItem")
  const { ui, open } = await mount({ request })
  open()
  await ui.findByText(model.name, {}, { timeout: 8000 })
  fireEvent.click(ui.getByText("夜间底图"))
  fireEvent.click(ui.getByLabelText("发送"))
  expect((await ui.findByRole("alert")).textContent).toMatch(/503/)
  fireEvent.click(ui.getByText("新对话"))
  fireEvent.click(ui.getByText("自然配色"))
  fireEvent.click(ui.getByLabelText("发送"))
  expect(await ui.findByText("已收到新请求")).toBeTruthy()
  await ui.findByLabelText("发送")
  expect(write.mock.calls.filter(([key]) => key.startsWith("mapseek:chat:"))).toEqual([])
})

it("drops note text from the conversation when only the note owner changes", async () => {
  const request = vi.fn<WorkbenchCartography["request"]>().mockImplementation(async () =>
    Response.json({ choices: [{ message: { content: "已检查" }, finish_reason: "stop" }] }))
  const { ui, host, change } = await mount({ request })
  fireEvent.click(ui.getByLabelText("批注历史"))
  fireEvent.click(await ui.findByLabelText("选择批注 1", {}, { timeout: 5000 }))
  fireEvent.click(ui.getByText(/将所选批注加入对话/))
  await ui.findByText(model.name, {}, { timeout: 5000 })
  fireEvent.click(ui.getByLabelText("发送"))
  await ui.findByText("已检查", {}, { timeout: 5000 })
  expect(JSON.stringify(request.mock.calls[0][0].body)).toContain("第一处批注")
  assert.isDefined(host.notes)
  vi.spyOn(host.notes, "noteKey").mockReturnValue(null)
  change("a")
  await ui.findByText(model.name)
  expect(ui.queryByText("已检查")).toBeNull()
  fireEvent.click(ui.getByText("自然配色"))
  fireEvent.click(ui.getByLabelText("发送"))
  await ui.findByText("已检查")
  expect(JSON.stringify(request.mock.calls[1][0].body)).not.toContain("第一处批注")
})

it("requires approval for a hosted transaction and keeps it undoable without saving", async () => {
  const request = vi.fn<WorkbenchCartography["request"]>()
  const { ui, editor, host, open } = await mount({ request })
  const edit = {
    expectedRevision: editor.getDesignSnapshot().revision,
    intentSummary: "添加底色",
    transaction: { operations: [{ op: "setLayerProperties", layerId: "land", paint: { "background-color": "#112233" } }] },
  }
  const tool = { id: "paint", type: "function", function: {
    name: "map_apply_transaction", arguments: JSON.stringify(edit),
  } }
  request.mockResolvedValueOnce(Response.json({ choices: [{
    message: { role: "assistant", content: "", tool_calls: [tool] }, finish_reason: "tool_calls",
  }] })).mockResolvedValueOnce(Response.json({ choices: [{
    message: { role: "assistant", content: "底色已添加" }, finish_reason: "stop",
  }] }))
  open()
  await ui.findByText(model.name)
  fireEvent.click(ui.getByText("自然配色"))
  fireEvent.click(ui.getByLabelText("发送"))
  const confirm = await screen.findByRole("button", { name: "允许" }, { timeout: 3000 })
  expect(editor.state.mapStyle.layers).toEqual(style.layers)
  fireEvent.click(confirm)
  await ui.findByText("底色已添加", {}, { timeout: 3000 })
  await ui.findByLabelText("发送")
  expect(editor.state.mapStyle.layers[0].paint).toEqual({ "background-color": "#112233" })
  expect(request.mock.calls[0][0].turn).toBe(request.mock.calls[1][0].turn)
  act(() => editor.onUndo())
  expect(editor.state.mapStyle.layers).toEqual(style.layers)
  expect(host.save).not.toHaveBeenCalled()
})
