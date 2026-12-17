// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { PanelResizeHandle, panels, readPanelWidth, type Panel } from "./PanelResizeHandle"

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

afterEach(() => {
  cleanup()
  for (const panel of Object.values(panels)) localStorage.removeItem(panel.storageKey)
})

it.each(Object.keys(panels) as Panel[])("remembers the %s width independently and resets on double-click", kind => {
  const panel = document.createElement("div")
  const map = document.createElement("div")
  Object.defineProperty(panel, "offsetWidth", { value: 316 })
  Object.defineProperty(map, "clientWidth", { value: 480 })
  const onChange = vi.fn()
  const view = render(
    <PanelResizeHandle kind={kind} panel={{ current: panel }} mapPanel={{ current: map }} rtl={false} onChange={onChange} />,
  )
  const handle = view.getByRole("separator", { name: panels[kind].label })
  expect(handle.getAttribute("aria-valuemax")).toBe("476")
  fireEvent.keyDown(handle, { key: "ArrowRight" })
  expect(onChange).toHaveBeenLastCalledWith(324)
  expect(readPanelWidth(kind)).toBe(324)
  for (const other of Object.keys(panels) as Panel[]) {
    if (other !== kind) expect(readPanelWidth(other)).toBeNull()
  }
  fireEvent.keyDown(handle, { key: "End" })
  expect(onChange).toHaveBeenLastCalledWith(476)
  fireEvent.doubleClick(handle)
  expect(onChange).toHaveBeenLastCalledWith(null)
  expect(readPanelWidth(kind)).toBeNull()
})
