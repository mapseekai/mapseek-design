// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import AppLayout from "./AppLayout"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { PanelResizeHandle, panels, readPanelWidth, type Panel } from "./PanelResizeHandle"

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { dir: () => "ltr" } }) }))

afterEach(() => {
  cleanup()
  useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  vi.restoreAllMocks()
  for (const panel of Object.values(panels)) localStorage.removeItem(panel.storageKey)
})

it.each(Object.keys(panels) as Panel[])("remembers the %s width independently and resets on double-click", kind => {
  const panel = document.createElement("div")
  const map = document.createElement("div")
  Object.defineProperty(panel, "offsetWidth", { value: 336 })
  Object.defineProperty(map, "clientWidth", { value: 480 })
  const onChange = vi.fn()
  const view = render(
    <PanelResizeHandle kind={kind} panel={{ current: panel }} mapPanel={{ current: map }} rtl={false} onChange={onChange} />,
  )
  const handle = view.getByRole("separator", { name: panels[kind].label })
  expect(handle.getAttribute("aria-valuemax")).toBe("496")
  fireEvent.keyDown(handle, { key: "ArrowRight" })
  expect(onChange).toHaveBeenLastCalledWith(344)
  expect(readPanelWidth(kind)).toBe(344)
  for (const other of Object.keys(panels) as Panel[]) {
    if (other !== kind) expect(readPanelWidth(other)).toBeNull()
  }
  fireEvent.keyDown(handle, { key: "End" })
  expect(onChange).toHaveBeenLastCalledWith(496)
  fireEvent.doubleClick(handle)
  expect(onChange).toHaveBeenLastCalledWith(null)
  expect(readPanelWidth(kind)).toBeNull()
})

it("drags the settings edge and restores its width when returning from another panel", () => {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(320)
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800)
  const switchTo = useEditorUiStore.getState().setActiveSideView
  switchTo("settings")
  const view = render(<AppLayout toolbar={<div />} map={<div />} layerList={<div />} listWidth="wide" />)
  const edge = () => view.getByRole("separator", { name: panels.settings.label })
  const handle = edge()
  handle.setPointerCapture = vi.fn()
  const pointer = { pointerId: 1, button: 0, isPrimary: true }
  fireEvent.pointerDown(handle, { ...pointer, clientX: 320 })
  fireEvent.pointerMove(handle, { ...pointer, clientX: 405 })
  expect(handle.parentElement?.style.getPropertyValue("--side-panel-width")).toBe("405px")
  fireEvent.pointerUp(handle, { ...pointer, clientX: 405 })
  expect(readPanelWidth("settings")).toBe(405)
  act(() => switchTo("fonts"))
  expect(view.getByRole("separator").parentElement?.style.getPropertyValue("--side-panel-width")).toBe("")
  act(() => switchTo("settings"))
  expect(edge().parentElement?.style.getPropertyValue("--side-panel-width")).toBe("405px")
  fireEvent.doubleClick(edge())
  expect(readPanelWidth("settings")).toBeNull()
})

it.each(["ai", "pick", "notes", "history"] as const)("resizes the %s tool from its left edge", toolKind => {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(352)
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800)
  const view = render(<AppLayout toolbar={<div />} map={<div />} layerList={<div />} toolPanel={<section />} toolKind={toolKind} />)
  const edge = view.getByRole("separator", { name: panels[toolKind].label })
  edge.setPointerCapture = vi.fn()
  const pointer = { pointerId: 1, button: 0, isPrimary: true }
  fireEvent.pointerDown(edge, { ...pointer, clientX: 800 })
  fireEvent.pointerMove(edge, { ...pointer, clientX: 700 })
  expect(edge.parentElement?.style.getPropertyValue("--tool-width")).toBe("452px")
  fireEvent.pointerUp(edge, { ...pointer, clientX: 700 })
  expect(readPanelWidth(toolKind)).toBe(452)
  fireEvent.keyDown(edge, { key: "ArrowLeft" })
  expect(readPanelWidth(toolKind)).toBe(360)
  fireEvent.doubleClick(edge)
  expect(readPanelWidth(toolKind)).toBeNull()
})
