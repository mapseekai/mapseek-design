// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, expect, it, vi } from "vitest"
import i18n from "../i18n"
import { createCartographySession } from "../lib/store/cartography-session"
import { ConfirmProvider } from "../ui/components/confirm-dialog"
import { describeStep } from "./CartographyTrace"
import * as client from "../lib/ai-client"
import AICartographyPanel from "./AICartographyPanel"
import type { WorkbenchNotes } from "../lib/map-design-notes"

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
  await i18n.changeLanguage("en")
  // Keep cold module loading outside the DOM query timeout for formatted answers.
  await import("../ui/ai-elements/markdown")
})
afterEach(cleanup)
function setup(map: import("maplibre-gl").Map | null = null, noteHost?: WorkbenchNotes) {
  const session = createCartographySession()
  const show = () =>
    render(
      <ConfirmProvider>
        <AICartographyPanel
          session={session}
          noteHost={noteHost}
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
  fireEvent.click(screen.getByText("Night basemap"))
  expect(session.getState().prompt).toMatch(/^批注内容\n.*night/i)
  expect(document.activeElement).toBe(screen.getByLabelText("Styling prompt"))
  fireEvent.click(screen.getByText("Configure AI model"))
  fireEvent.click(screen.getByText("Cancel"))
  expect(
    Array.from(
      screen.getByLabelText("Styling prompt").querySelectorAll(".cm-line"),
      (line) => line.textContent,
    ).join("\n"),
  ).toBe(session.getState().prompt)
  expect(session.getState().messages).toHaveLength(0)
})
it("separates layer tags from the Mapseek Chat bubble and renders Markdown tables", async () => {
  const { session, show } = setup()
  const content = "@街区填充 和 @河流 怎么搭配？请给出配色表。"
  session.setState({ messages: [
    { role: "user", content, layerIds: ["街区填充", "河流"] },
    { role: "assistant", content: "| 图层 | 颜色 |\n| --- | --- |\n| 河流 | 蓝色 |" },
  ] })
  show()
  const log = screen.getByRole("log", { name: "Cartography conversation" })
  expect(log.closest('[data-slot="chat-thread"]')).toBeTruthy()
  const user = log.querySelector('[data-from="user"]')
  expect(user?.getAttribute("data-align")).toBe("end")
  expect(user?.querySelector('[data-slot="bubble"]')?.getAttribute("data-variant")).toBe("default")
  const header = within(log).getByRole("group", { name: "Referenced layers" })
  expect(header.getAttribute("data-slot")).toBe("message-header")
  expect(Array.from(header.querySelectorAll('[data-slot="tag"]'), tag => tag.textContent)).toEqual(["@街区填充", "@河流"])
  expect(header.nextElementSibling?.textContent).toBe("怎么搭配？请给出配色表。")
  expect(session.getState().messages[0].content).toBe(content)
  const table = await within(log).findByRole("table")
  expect(table.closest('[data-slot="bubble"]')?.getAttribute("data-variant")).toBe("ghost")
  expect(within(table).getByRole("cell", { name: "蓝色" })).toBeTruthy()
})

it("keeps layer names in instructions and avoids an empty bubble for a tag-only message", () => {
  const { session, show } = setup()
  session.setState({ messages: [
    { role: "user", content: '@河流 调亮，@"rail line" 调暗', layerIds: ["河流", "rail line"] },
    { role: "user", content: '＠河流、@"rail line"', layerIds: ["河流", "rail line"] },
  ] })
  show()
  const [first, second] = screen.getByRole("log").querySelectorAll('[data-from="user"]')
  expect(first.querySelector('[data-slot="bubble-content"]')?.textContent).toBe("河流 调亮，rail line 调暗")
  expect(second.querySelectorAll('[data-slot="tag"]')).toHaveLength(2)
  expect(second.querySelector('[data-slot="bubble"]')).toBeNull()
})

async function scrollUpInChat() {
  const viewport = screen.getByRole("region", { name: "Cartography messages" })
  const button = screen.getByRole("button", { name: "Jump to latest" })
  expect(button.getAttribute("data-active")).toBe("false")
  const scrollTo = vi.fn(({ top }: ScrollToOptions) => { viewport.scrollTop = top ?? 0 })
  Object.defineProperties(viewport, {
    scrollHeight: { value: 960, configurable: true },
    clientHeight: { value: 260, configurable: true },
    scrollTo: { value: scrollTo, configurable: true },
  })
  // jsdom does not lay out the content. The scroller measures its real bottom, excluding the spacer.
  const content = within(viewport).getByRole("log").firstElementChild
  if (!content) throw new Error("Expected a message list inside the chat log")
  content.getBoundingClientRect = () => new DOMRect(0, -viewport.scrollTop, 400, 960)
  fireEvent.scroll(viewport, { target: { scrollTop: 700 } })
  fireEvent.wheel(viewport, { deltaY: -80 })
  fireEvent.scroll(viewport, { target: { scrollTop: 220 } })
  await waitFor(() => expect(button.getAttribute("data-active")).toBe("true"))
  return { viewport, button, scrollTo }
}

it("leaves the reader in place and scrolls smoothly back to a completed reply", async () => {
  const { session, show } = setup()
  session.setState({ messages: [
    { role: "user", content: "看看地图" },
    { role: "assistant", content: "当前结果" },
  ] })
  show()
  const { viewport, button, scrollTo } = await scrollUpInChat()
  // Showing the arrow should preserve Mapseek's neutral scroll button colors.
  expect(button.classList.contains("data-[active=true]:bg-selection-bg")).toBe(false)
  expect(button.classList.contains("data-[active=true]:text-primary")).toBe(false)
  act(() => session.setState(({ messages }) => ({
    messages: [messages[0], { role: "assistant", content: "当前结果已更新" }],
  })))
  await screen.findByText("当前结果已更新")
  expect(viewport.scrollTop).toBe(220)
  fireEvent.click(button)
  expect(scrollTo).toHaveBeenCalledWith({ top: 700, behavior: "smooth" })
  fireEvent.scroll(viewport)
  await waitFor(() => expect(button.getAttribute("data-active")).toBe("false"))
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
  fireEvent.click(screen.getByText("New chat"))
  expect(screen.queryByText("读取地图 · 完成")).toBeNull()
  expect(screen.getByText("Natural palette")).toBeTruthy()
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
  expect(screen.queryByText("Query layers")).toBeNull()
  const summary = screen.getByRole("button", { name: /Cartography actions.*2 calls · 1 failed/ })
  expect(summary.getAttribute("data-slot")).toBe("task-trigger")
  expect(summary.getAttribute("data-status")).toBe("failed")
  expect(summary.getAttribute("aria-expanded")).toBe("false")
  fireEvent.click(summary)
  fireEvent.click(await screen.findByText("Query layers"))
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

it.each([true, false])("shows selection data before sending and honors removal (%s)", async remove => {
  const { session, show } = setup()
  const picked = {
    revision: 1, scope: "similar" as const, match: { property: "kind", value: "synthetic" },
    target: { layerId: "line", sourceId: "sample", anchor: [1, 2] as [number, number],
      geometryType: "LineString", properties: { kind: "synthetic" } },
  }
  session.setState({
    picked, prompt: "改为蓝色",
    profiles: [{ id: crypto.randomUUID(), model: "local", protocol: "openai", name: "Mock",
      endpoint: "/v1", apiKey: "", requiresKey: false }],
  })
  let context: unknown
  const mock = vi.spyOn(client, "runCartography").mockImplementation(async ({ execute, onMessage }) => {
    context = await execute("map_get_context", {})
    onMessage("模拟完成")
  })
  try {
    show()
    act(() => screen.getByRole("button", { name: "Similar features · line" }).focus())
    expect((await screen.findByText(/Match condition · kind/)).textContent).toContain("synthetic")
    if (remove) fireEvent.click(screen.getByLabelText("Remove Similar features · line"))
    expect(session.getState().prompt).toBe("改为蓝色")
    fireEvent.click(screen.getByRole("button", { name: "Send" }))
    await screen.findByText("模拟完成")
    expect(context).toMatchObject({ selection: remove ? null : picked })
    const sent = mock.mock.calls[0][0].messages[0].content
    if (remove) expect(sent).toBe("改为蓝色")
    else expect(sent).toContain(JSON.stringify(picked.match))
  } finally {
    mock.mockRestore()
  }
})

it("only reports validation success for an explicit, error-free result", () => {
  const describe = (result: unknown) => describeStep("map_validate", {}, result)
  expect(describe({ valid: true, errors: [] }).detail).toBe("Style validation passed")
  expect(describe({ error: "AI_STYLE_INVALID：无效操作" }).error).toBe("无效操作")
  expect(describe({ errors: ["缺少字段"] }).detail).toBe("缺少字段")
  for (const result of [null, {}, { valid: false }, { error: "失败" }, { valid: true, errors: ["无效"] }]) {
    expect(describe(result).error).toBeTruthy()
    expect(describe(result).detail).not.toContain("Style validation passed")
  }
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
  expect(screen.getByLabelText("Styling prompt").textContent).toBe("颜色淡一些")
  expect(document.querySelector('[data-slot="hover-card-content"]')).toBeNull()
  const tag = screen.getByRole("button", { name: "Single feature · roads" })
  fireEvent.pointerEnter(tag, { pointerType: "mouse" })
  fireEvent.mouseEnter(tag)
  fireEvent.mouseMove(tag)
  fireEvent.pointerMove(tag, { pointerType: "mouse" })
  expect((await screen.findByText(/滨江路/)).closest('[data-slot="hover-card-content"]')).toBeTruthy()
  fireEvent.click(screen.getByLabelText("Remove Single feature · roads"))
  expect(session.getState().picked).toBeUndefined()
  expect(session.getState().notes).toHaveLength(1)
  act(() => screen.getByRole("button", { name: "Annotation · 调整标注" }).focus())
  expect((await screen.findByText(/调整标注 Location · 3, 4/)).closest('[data-slot="hover-card-content"]')).toBeTruthy()
  fireEvent.click(screen.getByLabelText("Remove Annotation · 调整标注"))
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
    fireEvent.click(screen.getByLabelText("Send"))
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
  const hint = "Describe styling requirements, type @ to select a layer"
  expect(screen.getByText(hint)).toBeTruthy()
  act(() => session.setState({
    notes: ["道路", "水面"].map((text) => ({
      id: text, text, scope: "location", target: { anchor: [3, 4] }, resolved: false,
    })),
  }))
  expect(screen.queryByText(hint)).toBeNull()
  fireEvent.click(screen.getByLabelText("Remove Annotation · 道路"))
  expect(screen.queryByText(hint)).toBeNull()
  fireEvent.click(screen.getByLabelText("Remove Annotation · 水面"))
  expect(screen.getByText(hint)).toBeTruthy()
})

it.each(["host", "applied", "reply", "failed", "stopped", "unchanged"])(
  "marks only unchanged submitted notes as processed after successful changes (%s)",
  async (outcome) => {
    const key = outcome === "host" ? "host:ai:notes" : "mapseek-design:notes:test"
    const { session, show } = setup(null, outcome === "host" ? { noteKey: () => key } : undefined)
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
      if (outcome === "stopped") fireEvent.click(screen.getByLabelText("Stop"))
      options.onMessage("处理结束")
    })
    try {
      show()
      fireEvent.click(screen.getByLabelText("Send"))
      expect(JSON.parse(localStorage.getItem(key) ?? "null")).toEqual(original)
      await screen.findByLabelText("Send")
      expect(run).toHaveBeenCalledOnce()
      expect(JSON.parse(localStorage.getItem(key) ?? "null")).toEqual(outcome === "applied" || outcome === "host" ? [{ ...note, resolved: true }, ...remaining] : original)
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
    const marker = popup.getByLabelText("Note 2: 改为蓝色")
    expect(marker.dataset.anchor).toBe("121,31")
    expect(popup.queryByLabelText(/其他批注/)).toBeNull()
    fireEvent.click(marker)
    expect(map.easeTo).toHaveBeenCalledWith({ center: note.target.anchor })
    fireEvent.change(popup.getByLabelText("Annotation content"), { target: { value: "改为绿色" } })
    await act(async () => { fireEvent.click(popup.getByText("Save annotation")) })
    const updated = { ...note, text: "改为绿色" }
    expect(JSON.parse(localStorage.getItem(key) ?? "null")).toEqual([other, updated])
    expect(session.getState().notes).toEqual([updated])
    expect(popup.getByLabelText("Note 2: 改为绿色")).toBeTruthy()
    fireEvent.click(screen.getByText("Annotation · 改为绿色"))
    expect(popup.getByLabelText<HTMLTextAreaElement>("Annotation content").value).toBe("改为绿色")
    fireEvent.click(popup.getByText("Cancel"))
    fireEvent.click(screen.getByLabelText("Remove Annotation · 改为绿色"))
    expect(container.children).toHaveLength(0)
    expect(session.getState().prompt).toBe("保留要求")
    expect(JSON.parse(localStorage.getItem(key) ?? "null")).toEqual([other, updated])
  } finally {
    localStorage.removeItem(key)
  }
})

it("does not consume Escape outside the annotating workbench or on repeat", () => {
  const canvas = document.createElement("canvas")
  const map = { getCanvas: () => canvas, getContainer: () => canvas, on: vi.fn(), off: vi.fn() }
  const { show } = setup(map as unknown as import("maplibre-gl").Map)
  const { container } = show()
  container.dataset.workbenchRoot = "left"
  const right = document.createElement("div")
  right.dataset.workbenchRoot = "right"
  const search = document.createElement("button")
  right.append(search)
  document.body.append(right)
  try {
    const toggle = screen.getByLabelText("Add annotation")
    fireEvent.click(toggle)
    expect(fireEvent.keyDown(search, { key: "Escape" })).toBe(true)
    expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(true)
    fireEvent.keyDown(toggle, { key: "Escape", repeat: true })
    expect(toggle.getAttribute("aria-pressed")).toBe("true")
    fireEvent.keyDown(toggle, { key: "Escape" })
    expect(toggle.getAttribute("aria-pressed")).toBe("false")
  } finally {
    right.remove()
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
  const toggle = screen.getByRole("button", { name: "Add annotation" })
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
  fireEvent.change(popup.getByLabelText("Note content"), { target: { value: "突出河流" } })
  try {
    await act(async () => { fireEvent.click(popup.getByText("Submit to chat")) })
    expect(session.getState().notes).toEqual(JSON.parse(localStorage.getItem(key) ?? "null"))
    expect(screen.getByText("Annotation · 突出河流")).toBeTruthy()
    expect(popup.getByLabelText("Note 1: 突出河流").dataset.anchor).toBe("120,30")
    expect(toggle.getAttribute("aria-pressed")).toBe("false")
    expect(canvas.style.cursor).toBe("grab")
    expect(session.getState().prompt).toBe("保持原有配色")
    expect(session.getState().messages).toEqual([])
  } finally {
    localStorage.removeItem(key)
  }
})

it.each([["Add image", "Add image"], ["Capture map", "Capture map"], ["Add annotation", "Add annotation on map"], ["Cartography mode: Direct execution", "Cartography mode: Direct execution"]])(
  "shows a tooltip on the %s button",
  async (label, hint) => {
    setup({} as import("maplibre-gl").Map).show()
    const button = screen.getByRole("button", { name: label })
    act(() => button.focus())
    expect((await screen.findByText(hint)).closest('[data-slot="tooltip-content"]')).toBeTruthy()
  },
)

it("keeps the mode picker icon-only when changing modes or selecting several specialists", async () => {
  setup().show()
  const trigger = screen.getByRole("button", { name: "Cartography mode: Direct execution" })
  expect(trigger.textContent).toBe("")
  expect(trigger.querySelectorAll("svg")).toHaveLength(1)
  fireEvent.keyDown(trigger, { key: "ArrowDown" })
  const menu = within(await screen.findByRole("menu"))
  expect(menu.getByRole("menuitemradio", { name: "Direct execution" }).getAttribute("aria-checked")).toBe("true")
  expect(menu.getByText("List changes first, then execute after confirmation").closest(".whitespace-normal")).toBeTruthy()
  expect(menu.getByText(/may incur charges/).closest(".whitespace-normal")).toBeTruthy()
  for (const name of ["Color palette", "Labeling"]) {
    const item = menu.getByRole("menuitemcheckbox", { name })
    fireEvent.click(item)
    expect(item.getAttribute("aria-checked")).toBe("true")
  }
  fireEvent.click(menu.getByRole("menuitemradio", { name: "Plan mode" }))
  const updated = screen.getByRole("button", { name: "Cartography mode: Plan mode · Color palette · Labeling" })
  expect(updated.textContent).toBe("")
  expect(updated.querySelectorAll("svg")).toHaveLength(1)
})

it.each(["running", "done"] as const)("hides detailed run metrics in the %s transcript but keeps the tool trace", status => {
  const { session, show } = setup()
  session.setState({ messages: [
    { role: "user", content: "检查配色", report: {
      status, reviews: [], ms: 17900, steps: [{
        label: "第 1 轮", tools: [], ms: 666, failed: false, inputTokens: 4065, outputTokens: 84,
        totalTokens: 4149, estimated: false, reasoningTokens: 12, cachedInputTokens: 3584,
      }],
    } },
    { role: "tool", content: "读取地图", step: { name: "map_get_context", title: "读取地图", detail: "完成" } },
    { role: "assistant", content: "已检查配色" },
  ] })
  show()
  const log = screen.getByRole("log")
  expect(log.textContent).toContain("Cartography actions")
  const task = within(log).getByRole("button", { name: /Cartography actions.*1 calls/ })
  expect(task.getAttribute("data-status")).toBe("completed")
  expect(task.closest('[data-from="assistant"]')).toBeTruthy()
  expect(log.textContent).toContain("已检查配色")
  expect(log.textContent).not.toMatch(/tokens|第 1 轮|Reasoning 12|Cache hits|思考 12|缓存命中/)
})

it("requires confirmation for full access and resets permissions in a new chat", async () => {
  const { session, show } = setup()
  show()
  const open = (mode: string) => fireEvent.keyDown(screen.getByLabelText("Approval mode: " + mode), { key: "ArrowDown" })
  open("Ask for approval")
  fireEvent.click(await screen.findByText("Assisted approval"))
  expect(session.getState().approval).toBe("assisted")
  open("Assisted approval")
  const full = await screen.findByRole("menuitemradio", { name: /Full access/ })
  expect(full.getAttribute("aria-checked")).toBe("false")
  expect(full.getAttribute("data-variant")).toBe("destructive")
  expect(full.querySelector('[data-slot="dropdown-menu-radio-item-indicator"]')?.classList.contains("text-destructive")).toBe(true)
  expect(screen.getByRole("menuitemradio", { name: /Assisted approval/ }).getAttribute("data-variant")).toBe("default")
  fireEvent.click(full)
  const allow = await screen.findByRole("button", { name: "Enable full access" })
  expect(session.getState().approval).toBe("assisted")
  await act(async () => fireEvent.click(allow))
  expect(session.getState().approval).toBe("full")
  fireEvent.click(screen.getByText("New chat"))
  expect(session.getState().approval).toBe("ask")
})

it("manually compacts a saved chat from the context meter and keeps the unsent draft", async () => {
  const { session, show } = setup()
  const id = crypto.randomUUID()
  const profile = {
    id: crypto.randomUUID(), name: "Test", protocol: "openai" as const, model: "test",
    endpoint: "https://example.org", requiresKey: false, apiKey: "",
  }
  const messages = [{ role: "user" as const, content: "请将道路改成绿色，并且保留水体原有的颜色。" },
    { role: "assistant" as const, content: "已完成道路配色调整。" }]
  session.setState({ profiles: [profile], chatId: id, messages, prompt: "未发送内容" })
  const fetch = vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: "道路已改绿" } }] }))
  vi.stubGlobal("fetch", fetch)
  try {
    show()
    fireEvent.click(await screen.findByLabelText(/Context usage \d+%/))
    fireEvent.click(await screen.findByText("Compact context manually"))
    await screen.findByText("Messages above compacted")
    expect(fetch.mock.calls[0][1].body).not.toContain("未发送内容")
    expect(session.getState().prompt).toBe("未发送内容")
    const { readChats, deleteChat } = await import("../lib/cartography-history")
    const saved = readChats(profile.id, "test")[0]
    expect(saved.messages[1].summary).toBe("道路已改绿")
    expect(saved.messages[1].compression?.steps[0].label).toBe("Context compaction")
    expect(saved.messages[0].content).toBe(messages[0].content)
    deleteChat(profile.id, "test", id)
  } finally {
    vi.unstubAllGlobals()
  }
})

it("shows streamed text immediately and saves one assistant message per step", async () => {
  const { session, show } = setup()
  const profile = {
    id: crypto.randomUUID(), name: "Test", protocol: "openai" as const, model: "test",
    endpoint: "https://example.org", requiresKey: false, apiKey: "",
  }
  session.setState({ profiles: [profile], prompt: "调整地图" })
  let write!: ReadableStreamDefaultController<Uint8Array>
  const response = new Response(new ReadableStream({ start(controller) { write = controller } }),
    { headers: { "content-type": "text/event-stream" } })
  const delta = (content: string, finish_reason: string | null = null) => {
    const chunk = { choices: [{ index: 0, delta: { content }, finish_reason }] }
    write.enqueue(new TextEncoder().encode("data: " + JSON.stringify(chunk) + "\n\n"))
  }
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response))
  try {
    show()
    fireEvent.click(screen.getByLabelText("Send"))
    delta("道路配色")
    expect(await screen.findByText("道路配色", {}, { timeout: 5000 })).toBeTruthy()
    expect(screen.getByLabelText("Stop")).toBeTruthy()
    const { viewport, button, scrollTo } = await scrollUpInChat()
    fireEvent.click(button)
    expect(scrollTo).toHaveBeenCalledWith({ top: 700, behavior: "instant" })
    fireEvent.scroll(viewport)
    await waitFor(() => expect(button.getAttribute("data-active")).toBe("false"))
    delta("已调整", "stop")
    write.close()
    await screen.findByLabelText("Send")
    expect(session.getState().messages).toHaveLength(2)
    const { readChats, removeProfileChats } = await import("../lib/cartography-history")
    expect(readChats(profile.id, "test")[0].messages[1].content).toBe("道路配色已调整")
    removeProfileChats(profile.id)
  } finally {
    vi.unstubAllGlobals()
  }
})

it.each(["Keep plan only", "Execute plan", "Stop"])("waits for a plan card decision and handles %s", async action => {
  const { session, show } = setup()
  const profile = {
    id: crypto.randomUUID(), name: "Test", protocol: "openai" as const, model: "test",
    endpoint: "https://example.org", requiresKey: false, apiKey: "",
  }
  const prompt = "分析配色"
  session.setState({ profiles: [profile], prompt, approval: "full" })
  const response = (content: string) => Response.json({
    choices: [{ message: { content }, finish_reason: "stop" }],
    usage: { prompt_tokens: 1234, completion_tokens: 52, total_tokens: 1286 },
  })
  const plan = { title: "河岸配色", summary: "保持对比度", steps: [
    { title: "提高亮度", layerIds: ["water"], change: "使用浅色" },
  ] }
  const fetch = vi.fn().mockResolvedValueOnce(response(JSON.stringify(plan))).mockResolvedValueOnce(response("任务完成"))
  vi.stubGlobal("fetch", fetch)
  try {
    show()
    fireEvent.keyDown(screen.getByLabelText("Cartography mode: Direct execution"), { key: "ArrowDown" })
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Plan mode" }))
    fireEvent.click(screen.getByLabelText("Send"))
    await screen.findByText("Execute plan", {}, { timeout: 5000 })
    expect(screen.getByText("河岸配色")).toBeTruthy()
    expect(screen.getByText("water")).toBeTruthy()
    expect(screen.getByText("使用浅色")).toBeTruthy()
    expect(fetch).toHaveBeenCalledOnce()
    expect(JSON.parse(fetch.mock.calls[0][1].body).tools).toBeUndefined()
    fireEvent.click(screen.getByRole("button", { name: action }))
    await screen.findByLabelText("Send")
    expect(screen.queryByText("Execute plan")).toBeNull()
    const accepted = action === "Execute plan"
    expect(fetch).toHaveBeenCalledTimes(accepted ? 2 : 1)
    expect(session.getState().prompt).toBe(accepted ? "" : prompt)
    const { readChats, removeProfileChats } = await import("../lib/cartography-history")
    const report = readChats(profile.id, "test")[0].messages[0].report
    expect(report?.plan).toEqual(plan)
    expect(report?.status).toBe(accepted ? "done" : action === "Stop" ? "stopped" : "planned")
    if (accepted) {
      fireEvent.click(screen.getByLabelText(/Context usage/))
      expect(await screen.findByText(/Last request measured/)).toBeTruthy()
      expect(screen.getByText(/Conversation total/).textContent).toContain((2 * 1286).toLocaleString())
    }
    removeProfileChats(profile.id)
  } finally {
    vi.unstubAllGlobals()
  }
})
