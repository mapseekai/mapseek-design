// @vitest-environment jsdom

import { type ComponentType, type ReactNode, useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import FieldSourceLayer from "./FieldSourceLayer"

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
  it("supports manual source-layer without metadata", () => {
    const onChange = vi.fn()
    render(<FieldSourceLayer sourceLayerIds={[]} onChange={onChange} />)
    fireEvent.change(
      screen.getByRole("combobox", {
        name: "Source Layer",
      }),
      {
        target: {
          value: "roads",
        },
      },
    )
    expect(onChange).toHaveBeenCalledWith("roads")
  })

  it("filters source layers and accepts both a suggestion and a custom name", async () => {
    const onChange = vi.fn()
    function Field() {
      const [value, setValue] = useState<string>()
      return (
        <FieldSourceLayer sourceLayerIds={["roads", "water"]} value={value} onChange={(next: string | undefined) => {
          setValue(next)
          onChange(next)
        }} />
      )
    }
    render(<Field />)
    const input = screen.getByRole("combobox", { name: "Source Layer" })
    expect(input.hasAttribute("list")).toBe(false)
    expect(input.getAttribute("data-wd-key")).toBe("layer-source-layer.input")
    fireEvent.focus(input)
    fireEvent.input(input, { inputType: "insertText", target: { value: "ro" } })
    const roads = await screen.findByRole("option", { name: "roads" })
    expect(screen.queryByRole("option", { name: "water" })).toBeNull()
    fireEvent.click(roads)
    expect(input).toHaveProperty("value", "roads")
    fireEvent.change(input, { target: { value: "custom_layer" } })
    fireEvent.blur(input)
    expect(input).toHaveProperty("value", "custom_layer")
    fireEvent.change(input, { target: { value: "" } })
    expect(onChange.mock.calls).toEqual([["ro"], ["roads"], ["custom_layer"], [undefined]])
  })
})
