// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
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
  it("preserves editable fonts when glyph metadata is unavailable", () => {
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
    const fontInput = screen.getAllByRole("combobox", {
      name: "fonts",
    })[0]
    expect((fontInput as HTMLInputElement).value).toBe("existing-font")
    expect(
      screen.getByText("Font list unavailable. Enter a font name supported by the glyph source."),
    ).toBeTruthy()
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.change(fontInput, {
      target: {
        value: "Noto Sans",
      },
    })
    fireEvent.blur(fontInput)
    expect(onChange).toHaveBeenLastCalledWith(["Noto Sans"])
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
    fireEvent.click(
      screen.getByRole("combobox", {
        name: "fonts",
      }),
    )
    fireEvent.keyDown(
      await screen.findByRole("option", {
        name: "Noto Sans SC",
      }),
      {
        key: "Enter",
      },
    )
    expect(onChange).toHaveBeenCalledWith(["font-uid"])
  })
})
