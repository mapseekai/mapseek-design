// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { createDemoHost } from "./host"
import { mountDesignWorkbench } from "../src/workbench"
import { createDemoFiles } from "./host-testing"

vi.mock("../src/workbench/components/MapMaplibreGl", () => ({ default: () => <div>Map</div> }))

let dispose: (() => void) | undefined
afterEach(() => {
  act(() => dispose?.())
  dispose = undefined
  document.body.replaceChildren()
})

async function mount(scenario = "default") {
  const container = document.createElement("div")
  document.body.append(container)
  const host = createDemoHost(false, scenario)
  await act(async () => { dispose = mountDesignWorkbench(container, undefined, host) })
  return host
}

it("exercises the demo toolbar, service scopes, sync and file round trip", async () => {
  const host = await mount()
  const scope = host.services?.placeSearch?.scopeKey?.()
  fireEvent.click(await screen.findByLabelText("插槽测试"))
  expect(await screen.findByRole("dialog", { name: "插槽测试" })).toBeTruthy()
  fireEvent.click(screen.getByText("切换明暗"))
  expect(host.environment?.theme?.()).toBe("dark")
  fireEvent.click(screen.getByText("刷新服务范围"))
  expect(host.services?.placeSearch?.scopeKey?.()).not.toBe(scope)
  expect(host.services?.cartography?.scopeKey?.()).toBe(host.rendering?.scopeKey?.())
  fireEvent.click(screen.getByText("立即同步"))
  await screen.findByText("内存数据同步完成")
  fireEvent.click(screen.getByText("测试文件读写"))
  await screen.findByText("文件上传、下载和内容校验通过")
})

it("renders the custom map and the recovery screen in separate scenarios", async () => {
  await mount("map")
  await screen.findByText("宿主地图 · 滨江街区")
  act(() => dispose?.())
  await mount("error")
  await screen.findByText("重新加载项目")
})

it("exposes forwarded prompts in place of managed models", async () => {
  const host = await mount("assistant")
  expect(host.services?.cartography).toBeUndefined()
  host.ui?.onPrompt?.("Test prompt")
  fireEvent.click(await screen.findByText("项目助手"))
  await screen.findByText("Test prompt")
})

it("exercises browser persistence without shadowing it with async stores", () => {
  const host = createDemoHost(false, "browser")
  expect(host.storage?.cartography).toBeUndefined()
  expect(host.storage?.notes).toBeUndefined()
  expect(host.document?.notes?.readNotes?.()).toEqual([])
  const history = host.services?.cartography?.history
  const id = crypto.randomUUID()
  history?.saveChat("demo", "test", id, [{ role: "user", content: "Hello" }])
  expect(history?.readChats("demo", "test")[0].id).toBe(id)
  history?.deleteChat("demo", "test", id)
})

it("imports a library through the dedicated host slot", () => {
  const commit = vi.fn(() => true)
  const slot = createDemoHost().resources?.styles?.import
  const view = render(slot?.({ canEdit: true, commit }))
  fireEvent.click(screen.getByText("导入夜间交通"))
  expect(commit).toHaveBeenCalledWith(expect.objectContaining({ name: "夜间交通" }))
  view.unmount()
})

it("isolates uploaded files and releases them on disposal", async () => {
  const { files, clear } = createDemoFiles()
  const input = { scope: "a", schemaVersion: 1 as const, signal: new AbortController().signal }
  const ref = await files.upload({ ...input, file: new Blob(["sample"]), name: "file", operationId: "1" })
  await expect(files.download({ ...input, scope: "b", ref })).rejects.toThrow()
  clear()
  await expect(files.download({ ...input, ref })).rejects.toThrow()
})
