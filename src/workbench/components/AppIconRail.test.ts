// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { createElement } from "react"
import { afterEach, describe, expect, test, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import AppIconRail from "./AppIconRail"

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

describe("AppIconRail navigation", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })

  test("opens each panel directly and marks only the current panel as active", () => {
    const onViewChange = vi.fn(useEditorUiStore.getState().setActiveSideView)
    render(createElement(AppIconRail, { onViewChange }))
    const panels = ["Layers", "Data Sources", "Fonts", "Icons", "Styles", "Code", "Settings"]
    const buttons = screen.getAllByRole("button")
    expect(buttons.map((button) => button.textContent)).toEqual(panels)
    expect(screen.getByRole("button", { pressed: true })).toBe(buttons[0])
    for (const button of buttons) {
      fireEvent.click(button)
      expect(screen.getByRole("button", { pressed: true })).toBe(button)
      expect(button.className).toContain("aria-pressed:bg-selection-bg")
      expect(button.className).toContain("aria-pressed:text-primary")
    }
    expect(onViewChange.mock.calls.map(([view]) => view)).toEqual([
      "layers", "sources", "fonts", "icons", "styles", "codeEditor", "settings",
    ])
  })
})
