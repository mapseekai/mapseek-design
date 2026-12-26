// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, expect, it, vi } from "vitest"
import { createCartographySession } from "../lib/store/cartography-session"
import { ConfirmProvider } from "../ui/components/confirm-dialog"
import { describeStep } from "./CartographyTrace"
import * as client from "../lib/ai-client"
import AICartographyPanel from "./AICartographyPanel"

beforeAll(async () => {
  // Keep cold module loading outside the DOM query timeout for formatted answers.
  await import("react-markdown")
})
afterEach(cleanup)
function setup() {
  const session = createCartographySession()
  const show = () =>
    render(
      <ConfirmProvider>
        <AICartographyPanel
          session={session}
          ready
          map={null}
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
    fireEvent.click(screen.getByText(/点选范围 · line/))
    expect(screen.getByText(/"scope": "similar"/).textContent).toContain("synthetic")
    if (remove) fireEvent.click(screen.getByRole("button", { name: "移除点选范围" }))
    expect(session.getState().prompt).toBe("改为蓝色")
    fireEvent.click(screen.getByRole("button", { name: "发送" }))
    await screen.findByText("模拟完成")
    expect(context).toMatchObject({ selection: remove ? null : picked })
    if (remove) expect(JSON.stringify(mock.mock.calls[0][0].messages)).not.toMatch(/点选范围|synthetic/)
  } finally {
    mock.mockRestore()
  }
})

it("only reports validation success for an explicit, error-free result", () => {
  const describe = (result: unknown) => describeStep("map_validate", {}, result)
  expect(describe({ valid: true, errors: [] }).detail).toBe("样式校验通过")
  expect(describe({ error: "AI_STYLE_INVALID：无效操作" }).error).toBe("无效操作")
  expect(describe({ errors: ["缺少字段"] }).detail).toBe("缺少字段")
  for (const result of [null, {}, { valid: false }, { error: "失败" }, { valid: true, errors: ["无效"] }]) {
    expect(describe(result).error).toBeTruthy()
    expect(describe(result).detail).not.toContain("样式校验通过")
  }
})
