// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { App } from "./App"
import FieldDocLabel from "./FieldDocLabel"
import { lazyPanel } from "./lazy-panel"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import i18n from "../i18n"

vi.mock("./MapMaplibreGl", () => ({ default: () => null }))
vi.mock("./Doc", () => { throw new Error("Offline") })
vi.mock("./MapDesignTools", () => { throw new Error("Offline") })
vi.mock("../lib/ai-style", () => { throw new Error("Offline") })

beforeEach(async () => {
  useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  await i18n.changeLanguage("en")
})
afterEach(cleanup)

it("keeps the editor usable when documentation cannot load", async () => {
  render(
    <>
      <input aria-label="Draft" defaultValue="My map" />
      <FieldDocLabel label="Width" fieldSpec={{ doc: "Line width" }} />
    </>,
    { onCaughtError: vi.fn() },
  )
  fireEvent.click(screen.getByLabelText("Width documentation"))
  expect((await screen.findByRole("alert")).textContent).toContain("Could not open documentation")
  const input = screen.getByLabelText<HTMLInputElement>("Draft")
  expect(input.value).toBe("My map")
  fireEvent.change(input, { target: { value: "Another map" } })
  expect(input.value).toBe("Another map")
})

it("shows an error inside the tools panel when its module cannot load", async () => {
  const app = new App({ confirm: async () => true })
  app.state = { ...app.state, loaded: true, mapTool: "pick" }
  render(app.render().props.toolPanel, { onCaughtError: vi.fn() })
  expect(screen.getByLabelText("Loading map tools").querySelector("[data-mapseek-loading]")).toBeTruthy()
  expect((await screen.findByRole("alert")).textContent).toContain("Could not open map design tools")
  expect(screen.queryByLabelText("Loading map tools")).toBeNull()
  expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy()
})

it("shares an in-flight preload and mounts the latest draft after reopening", async () => {
  function Content({ draft }: { draft: string }) {
    return <p>{draft}</p>
  }
  const load = vi.fn(async () => ({ default: Content }))
  const Panel = lazyPanel(load, "Loading panel…", "Could not open panel.")
  Panel.preload()
  const view = render(<Panel draft="Old" />)
  view.rerender(null)
  view.rerender(<Panel draft="First" />)
  view.rerender(<Panel draft="Unsaved" />)
  expect(await screen.findByText("Unsaved")).toBeTruthy()
  view.rerender(null)
  view.rerender(<Panel draft="Reopened" />)
  expect(screen.getByText("Reopened")).toBeTruthy()
  expect(load).toHaveBeenCalledTimes(1)
})

it("retries a failed module with the latest props", async () => {
  function Content({ name }: { name: string }) {
    return <p>{name}</p>
  }
  const load = vi.fn(async () => ({ default: Content })).mockRejectedValueOnce(new Error("Offline"))
  const Panel = lazyPanel(load, "Loading documentation…", "Could not open documentation.")
  const view = render(<Panel name="Old layer" />, { onCaughtError: vi.fn() })
  const retry = await screen.findByRole("button", { name: "Retry" })
  view.rerender(<Panel name="Current layer" />)
  fireEvent.click(retry)
  expect(await screen.findByText("Current layer")).toBeTruthy()
  expect(screen.queryByRole("alert")).toBeNull()
  expect(load).toHaveBeenCalledTimes(2)
})

it("keeps the draft untouched when a tool transaction cannot load", async () => {
  const app = new App({ confirm: async () => true })
  app.state = { ...app.state, loaded: true, mapTool: "pick" }
  const before = app.getDesignSnapshot()
  await expect(app.applyCartography({
    expectedRevision: before.revision, intentSummary: "Edit a layer", transaction: {},
  })).rejects.toThrow("Could not load the style editor. Please retry.")
  expect(app.getDesignSnapshot()).toEqual(before)
})

it("isolates failed export imports from the draft", async () => {
  vi.doMock("./modals/ModalExport", () => { throw new Error("Offline") })
  const app = new App({ confirm: async () => true })
  app.state = {
    ...app.state,
    loaded: true,
  }
  app.handleExport()
  const dialog = app.render().props.modals.find((item: { key?: string } | null) => item?.key === "modal-export")
  render(<><input aria-label="Draft" defaultValue="My map" />{app.mapRenderer()}{dialog}</>, { onCaughtError: vi.fn() })
  expect(await screen.findByRole("dialog", { name: "Could not open dialog." })).toBeTruthy()
  expect(screen.getByText("Retry")).toBeTruthy()
  expect(screen.getByLabelText<HTMLInputElement>("Draft").value).toBe("My map")
})

it("keeps a failed settings import inside the side panel and offers a retry", async () => {
  vi.doMock("./SettingsPanel", () => { throw new Error("Offline") })
  const app = new App({ confirm: async () => true })
  app.state = { ...app.state, loaded: true }
  useEditorUiStore.setState({ activeSideView: "settings" })
  render(app.render().props.layerList, { onCaughtError: vi.fn() })
  expect((await screen.findByRole("alert")).textContent).toContain("Could not open panel")
  expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy()
})
