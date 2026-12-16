// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import InputFont from "./InputFont"

vi.mock("../i18n", () => ({
  default: {
    t: (key: string) => key,
  },
}))
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      dir: () => "ltr",
    },
  }),
  Trans: ({ children }: { children?: ReactNode }) => children,
  withTranslation:
    () =>
    <P extends object>(C: ComponentType<P & { t: (key: string) => string }>) =>
    (props: P) => <C {...props} t={(key: string) => key} />,
}))
describe("spec-alignment", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("preserves editable fonts when glyph metadata is unavailable", async () => {
    const onChange = vi.fn()
    render(
      <InputFont
        name="fonts"
        fonts={[]}
        default={["Open Sans Regular"]}
        value={["existing-font"]}
        onChange={onChange}
      />,
    )
    const trigger = screen.getByRole("button", { name: "Choose font from source" })
    expect(trigger.textContent).toContain("existing-font")
    expect(screen.queryByRole("textbox")).toBeNull()
    fireEvent.click(trigger)
    const fontInput = await screen.findByRole("textbox", { name: "Search fonts" })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.change(fontInput, { target: { value: "Noto Sans" } })
    fireEvent.keyDown(fontInput, { key: "Enter" })
    expect(onChange).toHaveBeenLastCalledWith(["Noto Sans"])
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull())
    fireEvent.click(trigger)
    fireEvent.click(
      screen.getByRole("button", {
        name: "Manage fonts",
      }),
    )
    expect(useEditorUiStore.getState().activeSideView).toBe("fonts")
  })
  it("selects fonts from the added glyph source by name and saves their IDs", async () => {
    useEditorUiStore.setState({
      fontNames: {
        "font-uid": "Noto Sans SC",
      },
    })
    const onChange = vi.fn()
    render(
      <InputFont
        name="fonts"
        default={["Open Sans Regular", "Arial Unicode MS Regular"]}
        onChange={onChange}
      />,
    )
    expect(screen.queryByText("Open Sans Regular")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Choose font from source" }))
    fireEvent.click(await screen.findByRole("button", { name: "Noto Sans SC" }))
    expect(onChange).toHaveBeenCalledWith(["font-uid"])
  })
  it("filters the font catalog and appends a custom fallback in order", async () => {
    useEditorUiStore.setState({ customFonts: ["City Sans"], fontNames: { main: "Primary Sans" } })
    const onChange = vi.fn()
    render(<InputFont name="fonts" value={["main"]} onChange={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: "Choose font from source" }))
    const selector = await screen.findByRole("combobox", { name: "Font source" })
    expect(selector.textContent).toBe("All")
    fireEvent.click(selector)
    fireEvent.keyDown(screen.getByRole("option", { name: "Custom fonts" }), { key: "Enter" })
    expect(screen.queryByRole("button", { name: "Primary Sans" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Add fallback font" }))
    fireEvent.click(screen.getByRole("button", { name: "City Sans" }))
    expect(onChange).toHaveBeenCalledWith(["main", "City Sans"])
  })
})
