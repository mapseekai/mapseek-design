// @vitest-environment jsdom
import * as client from "../lib/ai-client"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeAll, expect, it, vi } from "vitest"
import { createCartographySession } from "../lib/store/cartography-session"
import { ConfirmProvider } from "../ui/components/confirm-dialog"
import AICartographyPanel from "./AICartographyPanel"

vi.mock("maplibre-gl", () => ({
  Marker: class {
    element: HTMLElement
    constructor({ element }: { element: HTMLElement }) { this.element = element }
    setLngLat(anchor: number[]) {
      this.element.dataset.anchor = anchor.join(",")
      return this
    }
    addTo(map: { getContainer(): HTMLElement }) {
      map.getContainer().append(this.element)
      return this
    }
    remove() { this.element.remove() }
  },
}))

beforeAll(async () => {
  // Keep cold module loading outside the DOM query timeout for formatted answers.
  await import("react-markdown")
})
afterEach(cleanup)
function setup(map: import("maplibre-gl").Map | null = null) {
  const session = createCartographySession()
  const show = () =>
    render(
      <ConfirmProvider>
        <AICartographyPanel
          session={session}
          ready
          map={map}
          getSnapshot={() => ({
            revision: 1,
            style: { id: "test", name: "街区", version: 8, sources: {}, layers: [] },
          })}
          apply={vi.fn()}
          onBusyChange={vi.fn()}
        />
      </ConfirmProvider>,
    )
  return { session, show }
}
it("adds a suggestion to a map note without submitting and keeps it through model setup", () => {
  const { session, show } = setup()
  session.setState({ prompt: "批注内容" })
  show()
  fireEvent.click(screen.getByText("夜间底图"))
  expect(session.getState().prompt).toMatch(/^批注内容\n.*夜间/)
  expect(document.activeElement).toBe(screen.getByLabelText("配图要求"))
  fireEvent.click(screen.getByText("配置 AI 模型"))
  fireEvent.click(screen.getByText("取消"))
  expect(
    Array.from(
      screen.getByLabelText("配图要求").querySelectorAll(".cm-line"),
      (line) => line.textContent,
    ).join("\n"),
  ).toBe(session.getState().prompt)
  expect(session.getState().messages).toHaveLength(0)
})
it("renders assistant formatting without loading external media and clears messages on new chat", async () => {
  const { session, show } = setup()
  session.setState({
    messages: [
      { role: "user", content: "地图" },
      { role: "tool", content: "读取地图 · 完成" },
      { role: "assistant", content: "**配色** ![图片](https://example.com/external.png)" },
    ],
  })
  show()
  expect((await screen.findByText("配色")).tagName).toBe("STRONG")
  expect(screen.queryByRole("img")).toBeNull()
  fireEvent.click(screen.getByText("新对话"))
  expect(screen.queryByText("读取地图 · 完成")).toBeNull()
  expect(screen.getByText("自然配色")).toBeTruthy()
})

it("isolates provider turns and persists only non-secret profile metadata", () => {
  const session = createCartographySession()
  const first = {
    id: crypto.randomUUID(),
    name: "City",
    model: "one",
    protocol: "openai" as const,
    endpoint: "https://api.openai.com/v1",
    apiKey: "dummy-private",
    requiresKey: true,
  }
  const second = {
    ...first,
    id: crypto.randomUUID(),
    name: "Land",
    model: "two",
    protocol: "anthropic" as const,
    endpoint: "https://api.anthropic.com/v1",
  }
  try {
    const { setProfiles } = session.getState()
    setProfiles([first])
    session.setState({ messages: [{ role: "user", content: "only first" }] })
    setProfiles([second, first])
    expect(session.getState().messages).toEqual([])
    setProfiles([first, second])
    expect(session.getState().messages[0].content).toBe("only first")
    expect(localStorage.getItem("mapseek:ai-profiles-v1")).not.toContain("dummy-private")
    expect(
      createCartographySession()
        .getState()
        .profiles.map((p) => [p.name, p.apiKey]),
    ).toEqual([
      ["City", ""],
      ["Land", ""],
    ])
    setProfiles([second])
    expect(createCartographySession().getState().profiles).toHaveLength(1)
  } finally {
    localStorage.removeItem("mapseek:ai-profiles-v1")
  }
})

it("groups repeated layer queries and exposes a failed step on demand", async () => {
  const { session, show } = setup()
  session.setState({
    messages: [
      { role: "user", content: "检查图层" },
      {
        role: "tool",
        content: "water",
        step: { name: "map_search_layers", title: "water", detail: "返回 2 个" },
      },
      {
        role: "tool",
        content: "road",
        step: { name: "map_search_layers", title: "road", detail: "关键词 road", error: "参数不正确" },
      },
      { role: "assistant", content: "分析结束" },
    ],
  })
  show()
  expect(screen.queryByText("查询图层")).toBeNull()
  expect(screen.getByText("1 次失败")).toBeTruthy()
  fireEvent.click(screen.getByText("配图操作"))
  fireEvent.click(await screen.findByText("查询图层"))
  expect(await screen.findByText("参数不正确")).toBeTruthy()
  fireEvent.click(screen.getByText("1. water"))
  expect(await screen.findByText("返回 2 个")).toBeTruthy()
})

it("clears feedback from the previous model when switching profiles", async () => {
  const { session, show } = setup()
  const { container } = show()
  const upload = container.querySelector('input[type="file"]')
  if (!upload) throw new Error("Missing image input")
  fireEvent.change(upload, { target: { files: [new File(["x"], "test.txt", { type: "text/plain" })] } })
  expect(await screen.findByText(/AI_IMAGE_INVALID/)).toBeTruthy()
  act(() => {
    session.setState({
      profiles: [
        {
          id: crypto.randomUUID(),
          name: "Test",
          protocol: "openai",
          model: "test",
          endpoint: "/v1",
          requiresKey: false,
          apiKey: "",
        },
      ],
    })
  })
  expect(screen.queryByText(/AI_IMAGE_INVALID/)).toBeNull()
})

it("keeps earlier answers rendered while typing and appending a new turn", async () => {
  const { session, show } = setup()
  const read = vi.fn(() => "**之前**")
  session.setState({
    messages: [{ role: "assistant", get content() { return read() } }],
  })
  show()
  await screen.findByText("之前")
  read.mockClear()
  for (let i = 0; i < 20; i++)
    act(() => session.setState(({ prompt }) => ({ prompt: prompt + "字" })))
  act(() => session.setState(({ messages }) => ({
    messages: [...messages, { role: "user", content: "继续" }, { role: "assistant", content: "**之后**" }],
  })))
  expect((await screen.findByText("之后")).tagName).toBe("STRONG")
  expect(read).not.toHaveBeenCalled()
})

it("previews map context separately from the editable prompt and removes tags independently", async () => {
  const { session, show } = setup()
  session.setState({
    prompt: "颜色淡一些",
    picked: {
      revision: 1,
      scope: "feature",
      target: {
        layerId: "roads", sourceId: "city", anchor: [1, 2], geometryType: "LineString",
        featureId: 12, properties: { name: "滨江路" },
      },
    },
    notes: [{ id: "a", text: "调整标注", scope: "location", target: { anchor: [3, 4] }, resolved: false }],
  })
  show()
  expect(screen.getByLabelText("配图要求").textContent).toBe("颜色淡一些")
  expect(document.querySelector('[data-slot="hover-card-content"]')).toBeNull()
  const tag = screen.getByRole("button", { name: "单个要素 · roads" })
  fireEvent.pointerEnter(tag, { pointerType: "mouse" })
  fireEvent.mouseEnter(tag)
  fireEvent.mouseMove(tag)
  fireEvent.pointerMove(tag, { pointerType: "mouse" })
  expect((await screen.findByText(/滨江路/)).closest('[data-slot="hover-card-content"]')).toBeTruthy()
  fireEvent.click(screen.getByLabelText("移除单个要素 · roads"))
  expect(session.getState().picked).toBeUndefined()
  expect(session.getState().notes).toHaveLength(1)
  act(() => screen.getByRole("button", { name: "批注 · 调整标注" }).focus())
  expect((await screen.findByText(/调整标注 位置 · 3, 4/)).closest('[data-slot="hover-card-content"]')).toBeTruthy()
  fireEvent.click(screen.getByLabelText("移除批注 · 调整标注"))
  expect(session.getState().notes).toHaveLength(0)
  expect(session.getState().prompt).toBe("颜色淡一些")
})

it("sends a note alone in full and restores the tag after a failed request", async () => {
  const { session, show } = setup()
  const note = {
    id: "a", text: "调整标注".repeat(100), scope: "location" as const,
    target: { anchor: [3, 4] as [number, number] }, resolved: false,
  }
  session.setState({
    notes: [note],
    profiles: [{
      id: crypto.randomUUID(), name: "Test", protocol: "openai", model: "test",
      endpoint: "/v1", requiresKey: false, apiKey: "",
    }],
  })
  const run = vi.spyOn(client, "runCartography").mockRejectedValue(new Error("测试失败"))
  try {
    show()
    fireEvent.click(screen.getByLabelText("发送"))
    expect(session.getState().notes).toHaveLength(0)
    await screen.findByText("测试失败")
    expect(run.mock.calls[0][0].messages[0].content).toContain(JSON.stringify([note]))
    expect(session.getState().notes).toEqual([note])
    expect(session.getState().prompt).toBe("")
  } finally {
    run.mockRestore()
  }
})

it("hides the empty prompt hint until the last context card is removed", () => {
  const { session, show } = setup()
  show()
  const hint = "描述配图要求，输入 @ 选择图层"
  expect(screen.getByText(hint)).toBeTruthy()
  act(() => session.setState({
    notes: ["道路", "水面"].map((text) => ({
      id: text, text, scope: "location", target: { anchor: [3, 4] }, resolved: false,
    })),
  }))
  expect(screen.queryByText(hint)).toBeNull()
  fireEvent.click(screen.getByLabelText("移除批注 · 道路"))
  expect(screen.queryByText(hint)).toBeNull()
  fireEvent.click(screen.getByLabelText("移除批注 · 水面"))
  expect(screen.getByText(hint)).toBeTruthy()
})

it.each(["applied", "reply", "failed", "stopped", "unchanged"])(
  "marks only unchanged submitted notes as processed after successful changes (%s)",
  async (outcome) => {
    const { session, show } = setup()
    const key = "mapseek-design:notes:test"
    const note = {
      id: "a", text: "改成蓝色", scope: "location" as const,
      target: { anchor: [3, 4] as [number, number] }, resolved: false,
    }
    const edited = { ...note, id: "b" }
    const remaining = [{ ...edited, text: "已修改" }, { ...note, id: "c" }]
    const original = [note, ...remaining]
    localStorage.setItem(key, JSON.stringify(original))
    session.setState({
      notes: [note, edited],
      profiles: [{
        id: crypto.randomUUID(), name: "Test", protocol: "openai", model: "test",
        endpoint: "/v1", requiresKey: false, apiKey: "",
      }],
    })
    const run = vi.spyOn(client, "runCartography").mockImplementation(async (options) => {
      if (outcome !== "reply") {
        options.onToolResult?.("map_apply_transaction", {}, { changed: outcome !== "unchanged" })
      }
      if (outcome === "failed") throw new Error("连接失败")
      if (outcome === "stopped") fireEvent.click(screen.getByLabelText("停止"))
      options.onMessage("处理结束")
    })
    try {
      show()
      fireEvent.click(screen.getByLabelText("发送"))
      expect(JSON.parse(localStorage.getItem(key) ?? "null")).toEqual(original)
      await screen.findByLabelText("发送")
      expect(run).toHaveBeenCalledOnce()
      expect(JSON.parse(localStorage.getItem(key) ?? "null")).toEqual(outcome === "applied" ? [{ ...note, resolved: true }, ...remaining] : original)
    } finally {
      run.mockRestore()
      localStorage.removeItem(key)
    }
  },
)

it("keeps the original marker number and edits a submitted note from the map or card", async () => {
  const container = document.createElement("div")
  const map = {
    getContainer: () => container,
    project: () => ({ x: 20, y: 30 }),
    on: vi.fn(), off: vi.fn(), easeTo: vi.fn(),
  }
  const { session, show } = setup(map as unknown as import("maplibre-gl").Map)
  const key = "mapseek-design:notes:test"
  const note = {
    id: "b", text: "改为蓝色", scope: "location" as const,
    target: { anchor: [121, 31] as [number, number] }, resolved: false,
  }
  const other = { ...note, id: "a", text: "其他批注" }
  localStorage.setItem(key, JSON.stringify([other, note]))
  try {
    session.setState({ notes: [note], prompt: "保留要求" })
    show()
    const popup = within(container)
    const marker = popup.getByLabelText("批注 2: 改为蓝色")
    expect(marker.dataset.anchor).toBe("121,31")
    expect(popup.queryByLabelText(/其他批注/)).toBeNull()
    fireEvent.click(marker)
    expect(map.easeTo).toHaveBeenCalledWith({ center: note.target.anchor })
    fireEvent.change(popup.getByLabelText("批注内容"), { target: { value: "改为绿色" } })
    await act(async () => { fireEvent.click(popup.getByText("保存批注")) })
    const updated = { ...note, text: "改为绿色" }
    expect(JSON.parse(localStorage.getItem(key) ?? "null")).toEqual([other, updated])
    expect(session.getState().notes).toEqual([updated])
    expect(popup.getByLabelText("批注 2: 改为绿色")).toBeTruthy()
    fireEvent.click(screen.getByText("批注 · 改为绿色"))
    expect(popup.getByLabelText<HTMLTextAreaElement>("批注内容").value).toBe("改为绿色")
    fireEvent.click(popup.getByText("取消"))
    fireEvent.click(screen.getByLabelText("移除批注 · 改为绿色"))
    expect(container.children).toHaveLength(0)
    expect(session.getState().prompt).toBe("保留要求")
    expect(JSON.parse(localStorage.getItem(key) ?? "null")).toEqual([other, updated])
  } finally {
    localStorage.removeItem(key)
  }
})

it("toggles map annotation from the composer and adds a saved card without sending or losing text", async () => {
  const container = document.createElement("div")
  const canvas = document.createElement("canvas")
  canvas.style.cursor = "grab"
  container.append(canvas)
  let click: (() => void) | undefined
  const map = {
    getContainer: () => container, getCanvas: () => canvas,
    project: () => ({ x: 100, y: 90 }),
    queryRenderedFeatures: () => [],
    on(name: string, handler: (event: unknown) => void) {
      if (name === "click") click = () => handler({ point: { x: 100, y: 90 }, lngLat: { lng: 120, lat: 30 } })
    },
    off(name: string) { if (name === "click") click = undefined },
  }
  const key = "mapseek-design:notes:test"
  const { session, show } = setup(map as unknown as import("maplibre-gl").Map)
  session.setState({ prompt: "保持原有配色" })
  show()
  const toggle = screen.getByRole("button", { name: "添加批注" })
  expect(click).toBeUndefined()
  fireEvent.click(toggle)
  expect(toggle.getAttribute("aria-pressed")).toBe("true")
  expect(canvas.style.cursor).toBe("crosshair")
  fireEvent.keyDown(toggle, { key: "Escape" })
  expect(click).toBeUndefined()
  expect(canvas.style.cursor).toBe("grab")
  fireEvent.click(toggle)
  fireEvent.click(toggle)
  expect(toggle.getAttribute("aria-pressed")).toBe("false")
  fireEvent.click(toggle)
  act(() => click?.())
  const popup = within(container)
  fireEvent.change(popup.getByLabelText("批注内容"), { target: { value: "突出河流" } })
  try {
    await act(async () => { fireEvent.click(popup.getByText("提交到对话")) })
    expect(session.getState().notes).toEqual(JSON.parse(localStorage.getItem(key) ?? "null"))
    expect(screen.getByText("批注 · 突出河流")).toBeTruthy()
    expect(popup.getByLabelText("批注 1: 突出河流").dataset.anchor).toBe("120,30")
    expect(toggle.getAttribute("aria-pressed")).toBe("false")
    expect(canvas.style.cursor).toBe("grab")
    expect(session.getState().prompt).toBe("保持原有配色")
    expect(session.getState().messages).toEqual([])
  } finally {
    localStorage.removeItem(key)
  }
})

it.each([["添加图片", "添加图片"], ["截取地图", "截取地图"], ["添加批注", "在地图上添加批注"]])(
  "shows a tooltip on the %s button",
  async (label, hint) => {
    setup({} as import("maplibre-gl").Map).show()
    const button = screen.getByRole("button", { name: label })
    act(() => button.focus())
    expect((await screen.findByText(hint)).closest('[data-slot="tooltip-content"]')).toBeTruthy()
  },
)
