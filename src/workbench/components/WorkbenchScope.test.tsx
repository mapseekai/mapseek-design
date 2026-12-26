// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { App } from "./App"
import { MapSearchControl } from "./MapSearchControl"
import ModalShortcuts from "./modals/ModalShortcuts"
import { ThemeProvider, useTheme } from "../ui/components/theme-provider"
import { Popover, PopoverContent, PopoverTrigger } from "../ui/components/popover"

vi.mock("./MapMaplibreGl", () => ({ default: () => null }))

function container() {
  const root = document.createElement("div")
  root.setAttribute("data-workbench-root", "")
  document.body.append(root)
  return root
}

afterEach(() => {
  cleanup()
  document.body.replaceChildren()
  localStorage.clear()
  vi.unstubAllGlobals()
})

it("routes history and Escape to the originating editor only", () => {
  function editor() {
    const root = container()
    const app = new App({ confirm: async () => true, shortcutRoot: root })
    app.onUndo = vi.fn()
    app.onRedo = vi.fn()
    app.setMapTool = vi.fn()
    app.setState = ((patch: object) => {
      app.state = { ...app.state, ...patch }
    }) as typeof app.setState
    app.setState({ mapTool: "pick" })
    window.addEventListener("keydown", app.handleKeyPress)
    const button = document.createElement("button")
    root.append(button)
    return { app, button, root }
  }
  const a = editor()
  const b = editor()
  const undo = { key: "z", ctrlKey: true }
  try {
    b.button.focus()
    fireEvent.keyDown(b.button, undo)
    fireEvent.keyDown(b.button, { ...undo, shiftKey: true })
    fireEvent.keyDown(b.button, { key: "Escape" })
    b.button.addEventListener("keydown", event => event.preventDefault())
    fireEvent.keyDown(b.button, undo)
    fireEvent.keyDown(b.button, { key: "Escape" })
    const input = document.createElement("textarea")
    b.root.append(input)
    fireEvent.keyDown(input, undo)
    fireEvent.keyDown(document.body, undo)
    const popup = document.createElement("div")
    popup.role = "dialog"
    document.body.append(popup)
    fireEvent.keyDown(popup, undo)
    fireEvent.keyDown(popup, { key: "Escape" })
    expect(a.app.onUndo).not.toHaveBeenCalled()
    expect(a.app.onRedo).not.toHaveBeenCalled()
    expect(a.app.setMapTool).not.toHaveBeenCalled()
    expect(b.app.onUndo).toHaveBeenCalledTimes(1)
    expect(b.app.onRedo).toHaveBeenCalledTimes(1)
    expect(b.app.setMapTool).toHaveBeenCalledTimes(1)
  } finally {
    for (const { app } of [a, b]) window.removeEventListener("keydown", app.handleKeyPress)
  }
})

function Toggle() {
  const { setTheme } = useTheme()
  return <button onClick={() => setTheme("dark")}>Dark</button>
}

it("isolates host, portal and cross-tab theme preferences", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  const root = container()
  const hostClass = document.documentElement.className
  localStorage.setItem("theme", "dark")
  const view = render(
    <ThemeProvider scope={root} storageKey="atlas:theme">
      <Toggle />
      <Popover><PopoverTrigger>Open</PopoverTrigger><PopoverContent>Popup</PopoverContent></Popover>
    </ThemeProvider>, { container: root },
  )
  expect(root.className).toBe("light")
  fireEvent.keyDown(document.body, { shiftKey: true, key: "D" })
  expect(localStorage.getItem("atlas:theme")).toBeNull()
  fireEvent.click(screen.getByText("Dark"))
  expect(localStorage.getItem("atlas:theme")).toBe("dark")
  fireEvent.click(screen.getByText("Open"))
  expect(screen.getByText("Popup").closest(".mapseek-theme.dark")).toBeTruthy()
  function remote(key: string) {
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key, newValue: "light", storageArea: localStorage })) })
  }
  remote("theme")
  expect(root.className).toBe("dark")
  remote("atlas:theme")
  expect(root.className).toBe("light")
  expect(document.documentElement.className).toBe(hostClass)
  view.unmount()
  expect(root.className).toBe("")
})

it("returns Escape focus to the editor and toggles help from its own portal", () => {
  const root = container()
  root.dataset.workbenchRoot = "one"
  root.tabIndex = -1
  const other = container()
  other.dataset.workbenchRoot = "two"
  const app = new App({ confirm: async () => true, shortcutRoot: root })
  const second = new App({ confirm: async () => true, shortcutRoot: other })
  second.toggleModal = vi.fn()
  document.body.addEventListener("keyup", app.handleShortcutKeyUp)
  document.body.addEventListener("keyup", second.handleShortcutKeyUp)
  try {
    const input = document.createElement("input")
    root.append(input)
    input.focus()
    fireEvent.keyUp(input, { key: "Escape" })
    expect(document.activeElement).toBe(root)
    app.setSideView = vi.fn()
    fireEvent.keyUp(root, { key: "D", shiftKey: true })
    expect(app.setSideView).not.toHaveBeenCalled()
    fireEvent.keyUp(root, { key: "d" })
    expect(app.setSideView).toHaveBeenCalledWith("sources")
    fireEvent.keyUp(root, { key: "?", shiftKey: true })
    expect(app.uiStore.getState().isOpen.shortcuts).toBe(true)
    render(
      <ThemeProvider scope={root} defaultTheme="light">
        <ModalShortcuts isOpen onOpenToggle={vi.fn()} />
      </ThemeProvider>, { container: root },
    )
    const dialog = screen.getByRole("dialog")
    expect(root.contains(dialog)).toBe(false)
    fireEvent.keyUp(dialog, { key: "?" })
    expect(app.uiStore.getState().isOpen.shortcuts).toBe(false)
    expect(second.toggleModal).not.toHaveBeenCalled()
  } finally {
    document.body.removeEventListener("keyup", app.handleShortcutKeyUp)
    document.body.removeEventListener("keyup", second.handleShortcutKeyUp)
    app.uiStore.getState().setModal("shortcuts", false)
  }
})

it("returns focus to embedded search before Escape closes the active tool", () => {
  const root = container()
  const app = new App({ confirm: async () => true, shortcutRoot: root })
  app.state = { ...app.state, mapTool: "history" }
  app.setMapTool = vi.fn()
  window.addEventListener("keydown", app.handleKeyPress)
  document.body.addEventListener("keyup", app.handleShortcutKeyUp)
  try {
    render(<MapSearchControl map={null} placeholder="Search" />, { container: root })
    fireEvent.click(screen.getByRole("button", { name: "Search" }))
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" })
    const button = screen.getByRole("button", { name: "Search" })
    fireEvent.keyUp(button, { key: "Escape" })
    expect(document.activeElement).toBe(button)
    fireEvent.keyDown(button, { key: "Escape", repeat: true })
    expect(app.setMapTool).not.toHaveBeenCalled()
    fireEvent.keyDown(button, { key: "Escape" })
    expect(app.setMapTool).toHaveBeenCalledExactlyOnceWith(null)
    app.state = { ...app.state, mapTool: null }
    fireEvent.click(button)
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" })
    fireEvent.keyUp(document.activeElement ?? document.body, { key: "Escape" })
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Search" }))
  } finally {
    window.removeEventListener("keydown", app.handleKeyPress)
    document.body.removeEventListener("keyup", app.handleShortcutKeyUp)
  }
})
