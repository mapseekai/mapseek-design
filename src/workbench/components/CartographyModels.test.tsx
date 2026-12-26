// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { createCartographySession } from "../lib/store/cartography-session"
import { ConfirmProvider } from "../ui/components/confirm-dialog"
import { runCartography } from "../lib/ai-client"
import { ModelPicker, ModelSettings } from "./CartographyModels"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setup(protocol: "openai" | "anthropic" = "openai") {
  const session = createCartographySession()
  session.setState({
    profiles: [{
      id: crypto.randomUUID(), name: "test", protocol, endpoint: "https://example.org",
      model: "old", apiKey: "", requiresKey: true,
    }],
    settings: true,
    prompt: "保留草稿",
  })
  render(<ConfirmProvider><ModelSettings session={session} /></ConfirmProvider>)
  const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  change("模型名称", " test-model ")
  change("API Key", "test-key")
  const test = () => fireEvent.click(screen.getByText("测试连接"))
  return { session, change, test }
}

it.each(["openai", "anthropic"] as const)("tests the unsaved %s draft without touching chats", async protocol => {
  const anthropic = protocol === "anthropic"
  const response = anthropic ? { content: [{ type: "text", text: "OK" }] } : { choices: [{ message: { content: "OK" } }] }
  const fetch = vi.fn().mockResolvedValue(Response.json(response))
  vi.stubGlobal("fetch", fetch)
  const { session, change, test } = setup(protocol)
  const initial = session.getState()
  test()
  expect(await screen.findByText(/连接成功/)).toBeTruthy()
  expect(fetch).toHaveBeenCalledOnce()
  const [url, options] = fetch.mock.calls[0]
  expect(url).toBe("https://example.org/v1/" + (anthropic ? "messages" : "chat/completions"))
  expect(options.headers.get(anthropic ? "x-api-key" : "Authorization")).toBe(anthropic ? "test-key" : "Bearer test-key")
  expect(JSON.parse(options.body)).toEqual({
    model: "test-model", messages: [{ role: "user", content: "Reply only with OK." }],
    ...(anthropic ? { max_tokens: 16 } : {}),
  })
  expect(session.getState()).toBe(initial)
  change("模型名称", "other")
  expect(screen.queryByText(/连接成功/)).toBeNull()
})

it("validates before testing and never echoes provider errors or secrets", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response("test-key", { status: 401 }))
  vi.stubGlobal("fetch", fetch)
  const { change, test } = setup()
  change("模型名称", "")
  test()
  expect(screen.getByRole("alert").textContent).toContain("请填写模型名称")
  expect(fetch).not.toHaveBeenCalled()
  change("模型名称", "model")
  test()
  const error = await screen.findByRole("alert")
  expect(error.textContent).toContain("401")
  expect(error.textContent).not.toContain("test-key")
})

it("cancels obsolete requests and rejects invalid responses", async () => {
  let finish: (response: Response) => void = () => {}
  const fetch = vi.fn().mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve }))
    .mockResolvedValueOnce(Response.json({ error: "invalid" }))
  vi.stubGlobal("fetch", fetch)
  const { change, test } = setup()
  test()
  expect(screen.getByText("测试中…")).toBeTruthy()
  change("服务地址", "https://example.org/v2")
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true)
  await act(async () => { finish(Response.json({ choices: [{ message: { content: "OK" } }] })) })
  expect(screen.queryByText(/连接成功/)).toBeNull()
  test()
  expect((await screen.findByRole("alert")).textContent).toContain("格式异常")
})

it("configures custom effort and validates context and output limits", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: "OK" } }] }))
  vi.stubGlobal("fetch", fetch)
  const { change, test } = setup()
  expect(screen.getByLabelText("上下文窗口").getAttribute("placeholder")).toBe("65536")
  expect(screen.getByLabelText("最大输出 token 数").getAttribute("placeholder")).toBe("4096")
  change("上下文窗口", "2048")
  test()
  expect(screen.getByRole("alert").textContent).toContain("小于上下文窗口")
  change("上下文窗口", "8192")
  change("最大输出 token 数", "8192")
  test()
  expect(screen.getByRole("alert").textContent).toContain("小于上下文窗口")
  change("最大输出 token 数", "512")
  fireEvent.click(screen.getByRole("switch"))
  fireEvent.click(screen.getByText("自定义"))
  change("档位 4", "深入")
  change("API 参数值 4", "extra")
  fireEvent.click(screen.getByLabelText("选择档位 4"))
  test()
  expect(await screen.findByText(/连接成功/)).toBeTruthy()
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ reasoning_effort: "extra", max_tokens: 512 })
})

it("switches effort without displaying aliases or losing chat and persists only metadata", async () => {
  const session = createCartographySession()
  session.setState({
    profiles: [{
      id: crypto.randomUUID(), name: "secret-alias", protocol: "openai", endpoint: "https://example.org",
      model: "demo", apiKey: "test-key", requiresKey: true, reasoningIndex: 0,
      reasoningLevels: ["low", "high"].map(value => ({ label: value, value })),
    }],
    messages: [{ role: "user", content: "hello" }],
  })
  render(<ModelPicker session={session} busy={false} />)
  const button = screen.getByRole("button", { name: "切换模型: demo" })
  expect(button.textContent).toBe("demolow")
  fireEvent.keyDown(button, { key: "ArrowDown" })
  const high = await screen.findByRole("menuitemradio", { name: "high" })
  expect(screen.getByRole("menuitemradio", { name: "low" }).getAttribute("aria-checked")).toBe("true")
  expect(screen.getByRole("menuitemradio", { name: "demo" }).getAttribute("aria-checked")).toBe("true")
  expect(screen.queryByText(/secret-alias|OpenAI/)).toBeNull()
  fireEvent.click(high)
  expect(button.textContent).toBe("demohigh")
  expect(session.getState().messages[0].content).toBe("hello")
  expect(createCartographySession().getState().profiles[0]).toMatchObject({ reasoningIndex: 1, apiKey: "" })
  localStorage.removeItem("mapseek:ai-profiles-v1")
})

it("trims history before the current turn and omits screenshot tools for text models", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ type: "message", stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 1 }, content: [{ type: "text", text: "OK" }] }))
  vi.stubGlobal("fetch", fetch)
  const config = {
    protocol: "anthropic" as const, endpoint: "https://example.org", model: "test", apiKey: "",
    contextWindow: 50000, maxOutputTokens: 500, imageInput: false,
    reasoningLevels: [{ label: "深入", value: "high" }], reasoningIndex: 0,
  }
  const run = () => runCartography({
    config, signal: new AbortController().signal,
    messages: [{ role: "user", content: "旧".repeat(55000) }, { role: "user", content: "new" }],
    execute: vi.fn(), assertCurrent: vi.fn(), onMessage: vi.fn(),
  })
  await run()
  const body = JSON.parse(fetch.mock.calls[0][1].body)
  expect(body).toMatchObject({ output_config: { effort: "high" }, max_tokens: 500 })
  expect(body.messages).toEqual([{ role: "user", content: [{ type: "text", text: "new" }] }])
  expect(JSON.stringify(body.tools)).not.toContain("map_render_preview")
  config.contextWindow = 501
  await expect(run()).rejects.toThrow("上下文窗口")
  expect(fetch).toHaveBeenCalledOnce()
})

it("keeps model settings when loading and resaving profiles with retired budget and price fields", () => {
  const key = "mapseek:ai-profiles-v1"
  const profile = {
    id: crypto.randomUUID(), name: "test", protocol: "openai", endpoint: "https://example.org",
    model: "old", requiresKey: true, contextWindow: 32768, maxOutputTokens: 2048, imageInput: false,
  }
  localStorage.setItem(key, JSON.stringify([{ ...profile, tokenBudget: 8192, inputPrice: 0.25, outputPrice: 1.35 }]))
  const session = createCartographySession()
  expect(session.getState().profiles).toEqual([{ ...profile, apiKey: "" }])
  render(<ConfirmProvider><ModelSettings session={session} /></ConfirmProvider>)
  expect(screen.queryByText(/单次任务预算|输入单价|输出单价/)).toBeNull()
  expect(screen.getByLabelText<HTMLInputElement>("上下文窗口").value).toBe("32768")
  expect(screen.getByLabelText<HTMLInputElement>("最大输出 token 数").value).toBe("2048")
  fireEvent.change(screen.getByLabelText("API Key"), { target: { value: "test-key" } })
  fireEvent.click(screen.getByText("使用此模型"))
  expect(JSON.parse(localStorage.getItem(key) ?? "[]")).toEqual([profile])
  localStorage.removeItem(key)
})
