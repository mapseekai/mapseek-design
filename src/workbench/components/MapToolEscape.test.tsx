// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { App } from "./App"
import { Select } from "../ui/components/select"
import { Popover, PopoverContent, PopoverTrigger } from "../ui/components/popover"

vi.mock("./MapMaplibreGl", () => ({ default: () => null }))

let app: App
beforeEach(() => {
  app = new App({ confirm: async () => true })
  app.setState = ((patch: object) => {
    app.state = { ...app.state, ...patch }
  }) as typeof app.setState
  app.setState({ mapTool: "pick", layerPreview: app.state.mapStyle })
  window.addEventListener("keydown", app.handleKeyPress)
  document.body.addEventListener("keyup", app.handleShortcutKeyUp)
})
afterEach(() => {
  window.removeEventListener("keydown", app.handleKeyPress)
  document.body.removeEventListener("keyup", app.handleShortcutKeyUp)
  cleanup()
})

const escape = { key: "Escape", code: "Escape" }

it.each(["拾取对象", "配置作用范围", "匹配属性", "fill-translate-anchor", "visibility"])(
  "dismisses %s without discarding the preview, then exits on the next Escape",
  (name) => {
    render(
      <Select aria-label={name} value="river">
        <Select.Item value="river">河流</Select.Item>
      </Select>,
    )
    const trigger = screen.getByRole("combobox", { name })
    fireEvent.click(trigger)
    const option = screen.getByRole("option")
    fireEvent.keyDown(option, escape)
    // Focus may still be in the closing portal or have returned to the trigger.
    fireEvent.keyUp(document.activeElement ?? document.body, escape)
    expect(trigger.getAttribute("aria-expanded")).toBe("false")
    expect(app.state.mapTool).toBe("pick")
    expect(app.state.layerPreview).toBe(app.state.mapStyle)
    fireEvent.keyDown(trigger, escape)
    fireEvent.keyUp(trigger, escape)
    expect(app.state.mapTool).toBeNull()
    expect(app.state.layerPreview).toBeUndefined()
  },
)

it("keeps the preview when closing a popover or holding Escape", () => {
  render(
    <Popover>
      <PopoverTrigger>调色板</PopoverTrigger>
      <PopoverContent><input aria-label="颜色" /></PopoverContent>
    </Popover>,
  )
  const trigger = screen.getByText("调色板")
  fireEvent.click(trigger)
  fireEvent.keyDown(screen.getByLabelText("颜色"), escape)
  fireEvent.keyUp(document.body, escape)
  fireEvent.keyDown(trigger, { ...escape, repeat: true })
  expect(app.state.mapTool).toBe("pick")
  expect(app.state.layerPreview).toBe(app.state.mapStyle)
  fireEvent.keyDown(document.body, escape)
  expect(app.state.mapTool).toBeNull()
})
