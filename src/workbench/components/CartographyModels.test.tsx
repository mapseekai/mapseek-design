// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, expect, it, vi } from "vitest"
import i18n from "../i18n"
import { hostProfiles } from "../lib/workbench-cartography"
import { createCartographySession } from "../lib/store/cartography-session"
import { ConfirmProvider } from "../ui/components/confirm-dialog"
import { runCartography } from "../lib/ai-client"
import { ModelPicker, ModelSettings } from "./CartographyModels"

beforeAll(async () => {
  await i18n.changeLanguage("en")
})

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
  change("Model name", " test-model ")
  change("API Key", "test-key")
  const test = () => fireEvent.click(screen.getByText("Test connection"))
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
  expect(await screen.findByText(/Connected successfully/)).toBeTruthy()
  expect(fetch).toHaveBeenCalledOnce()
  const [url, options] = fetch.mock.calls[0]
  expect(url).toBe("https://example.org/v1/" + (anthropic ? "messages" : "chat/completions"))
  expect(options.headers.get(anthropic ? "x-api-key" : "Authorization")).toBe(anthropic ? "test-key" : "Bearer test-key")
  expect(JSON.parse(options.body)).toEqual({
    model: "test-model", messages: [{ role: "user", content: "Reply only with OK." }],
    ...(anthropic ? { max_tokens: 16 } : {}),
  })
  expect(session.getState()).toBe(initial)
  change("Model name", "other")
  expect(screen.queryByText(/Connected successfully/)).toBeNull()
})

it("validates before testing and never echoes provider errors or secrets", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response("test-key", { status: 401 }))
  vi.stubGlobal("fetch", fetch)
  const { change, test } = setup()
  change("Model name", "")
  test()
  expect(screen.getByRole("alert").textContent).toContain("Enter a model name")
  expect(fetch).not.toHaveBeenCalled()
  change("Model name", "model")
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
  expect(screen.getByText("Testing…")).toBeTruthy()
  change("Service endpoint", "https://example.org/v2")
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true)
  await act(async () => { finish(Response.json({ choices: [{ message: { content: "OK" } }] })) })
  expect(screen.queryByText(/Connected successfully/)).toBeNull()
  test()
  expect((await screen.findByRole("alert")).textContent).toContain("Unexpected response format")
})

it("configures custom effort and validates context and output limits", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: "OK" } }] }))
  vi.stubGlobal("fetch", fetch)
  const { change, test } = setup()
  expect(screen.getByLabelText("Context window").getAttribute("placeholder")).toBe("65536")
  expect(screen.getByLabelText("Max output tokens").getAttribute("placeholder")).toBe("4096")
  change("Context window", "2048")
  test()
  expect(screen.getByRole("alert").textContent).toContain("less than the context window")
  change("Context window", "8192")
  change("Max output tokens", "8192")
  test()
  expect(screen.getByRole("alert").textContent).toContain("less than the context window")
  change("Max output tokens", "512")
  fireEvent.click(screen.getByRole("switch"))
  fireEvent.click(screen.getByText("Custom"))
  change("Level 4", "深入")
  change("API parameter value 4", "extra")
  fireEvent.click(screen.getByLabelText("Select level 4"))
  test()
  expect(await screen.findByText(/Connected successfully/)).toBeTruthy()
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
  const button = screen.getByRole("button", { name: "Switch model: demo" })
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
  expect(screen.queryByText(/budget|input price|output price|单次任务预算|输入单价|输出单价/i)).toBeNull()
  expect(screen.getByLabelText<HTMLInputElement>("Context window").value).toBe("32768")
  expect(screen.getByLabelText<HTMLInputElement>("Max output tokens").value).toBe("2048")
  fireEvent.change(screen.getByLabelText("API Key"), { target: { value: "test-key" } })
  fireEvent.click(screen.getByText("Use this model"))
  expect(JSON.parse(localStorage.getItem(key) ?? "[]")).toEqual([profile])
  localStorage.removeItem(key)
})

it("leaves the standalone profiles and settings intact across hosted sessions", async () => {
  const key = "mapseek:ai-profiles-v1"
  const saved = JSON.stringify([{
    id: crypto.randomUUID(), name: "Personal", protocol: "openai", model: "personal",
    endpoint: "https://example.org", requiresKey: true,
  }])
  localStorage.setItem(key, saved)
  try {
    const service = { listModels: vi.fn(), request: vi.fn() }
    const hosted = createCartographySession(service)
    expect(hosted.getState().profiles).toEqual([])
    const model = { id: "team", name: "Team", model: "team-v1" }
    hosted.getState().setProfiles(hostProfiles(service, [model]))
    expect(hosted.getState().profiles.map(p => p.id)).toEqual(["team"])
    hosted.getState().setProfiles([])
    expect(hosted.getState().profiles).toEqual([])
    expect(localStorage.getItem(key)).toBe(saved)

    const standalone = createCartographySession()
    render(<ModelPicker session={standalone} busy={false} />)
    fireEvent.keyDown(screen.getByLabelText("Switch model: personal"), { key: "ArrowDown" })
    fireEvent.click(await screen.findByRole("menuitem", { name: "Manage models" }))
    expect(standalone.getState().settings).toBe(true)
    expect(standalone.getState().profiles[0].apiKey).toBe("")
  } finally {
    localStorage.removeItem(key)
  }
})

it("uses only valid and distinct host IDs and ignores unsupported profile fields", () => {
  const service = { listModels: vi.fn(), request: vi.fn() }
  const one = { id: "one", name: "First", model: "one", endpoint: "https://example.org", apiKey: "ignored" }
  const two = { id: "two", name: "Second", model: "two", isDefault: true }
  expect(hostProfiles(service, [one, two], "removed")[0].id).toBe("two")
  expect(hostProfiles(service, [one, two], one.id)[0]).toMatchObject({ id: "one", apiKey: "", requiresKey: false })
  expect(hostProfiles(service, [one])[0].endpoint).not.toBe(one.endpoint)
  expect(() => hostProfiles(service, [one, one])).toThrow()
  expect(() => hostProfiles(service, [{ ...one, model: " " }])).toThrow()
})
