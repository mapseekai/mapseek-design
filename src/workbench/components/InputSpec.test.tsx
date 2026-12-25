// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { latest as latestScenario } from "@maplibre/maplibre-gl-style-spec"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { validateSpecValue, maplibreStyleSpec as latest } from "../../index"
import type { StyleFieldSpec } from "../../style-spec-types"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import InputSpec from "./InputSpec"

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
    <P extends object>(Component: ComponentType<P & { t: (key: string) => string }>) =>
    (props: P) => <Component {...props} t={(key: string) => key} />,
}))
describe("spec-alignment", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("shows icon fit padding with number steppers in one row and edits sides in style order", () => {
    const onChange = vi.fn()
    const fieldName = "icon-text-fit-padding"
    render(
      <InputSpec
        fieldName={fieldName}
        fieldSpec={latest.layout_symbol[fieldName] as StyleFieldSpec}
        value={[1, 2, 3, 4]}
        onChange={onChange}
      />,
    )
    const inputs = ["Top", "Right", "Bottom", "Left"].map((side) => {
      const label = screen.getByText(side).closest("label")
      if (!label) throw new Error(`Missing padding label for ${side}`)
      const input = screen.getByRole("textbox", { name: `${fieldName} ${side}` })
      expect(label.contains(input)).toBe(true)
      const field = within(label)
      expect(field.getByRole("button", { name: "Decrease value" })).toBeTruthy()
      expect(field.getByRole("button", { name: "Increase value" })).toBeTruthy()
      return input
    })
    const grid = inputs[0].closest(".grid-cols-4")
    expect(grid?.children).toHaveLength(4)
    expect(inputs.every(input => grid?.contains(input))).toBe(true)
    fireEvent.focus(inputs[1])
    fireEvent.change(inputs[1], { target: { value: "12" } })
    fireEvent.blur(inputs[1])
    expect(onChange).toHaveBeenLastCalledWith(fieldName, [1, 12, 3, 4])
  })

  it("labels Z order icons and commits the original style values", () => {
    const onChange = vi.fn()
    render(
      <InputSpec
        fieldName="symbol-z-order"
        fieldSpec={latest.layout_symbol["symbol-z-order"] as StyleFieldSpec}
        onChange={onChange}
      />,
    )
    expect(screen.getByRole("radio", { name: "Auto" })).toHaveProperty("checked", true)
    fireEvent.click(screen.getByRole("radio", { name: "Viewport-y" }))
    expect(onChange).toHaveBeenLastCalledWith("symbol-z-order", "viewport-y")
    fireEvent.click(screen.getByRole("radio", { name: "Source order" }))
    expect(onChange).toHaveBeenLastCalledWith("symbol-z-order", "source")
  })
  it("adds valid anchor pairs and edits structured projections", () => {
    const onChange = vi.fn()
    render(
      <InputSpec
        fieldName="text-variable-anchor-offset"
        fieldSpec={latest.layout_symbol["text-variable-anchor-offset"] as StyleFieldSpec}
        onChange={onChange}
      />,
    )
    fireEvent.click(
      screen.getByRole("button", {
        name: "Add anchor",
      }),
    )
    expect(
      validateSpecValue(
        onChange.mock.calls[0][1],
        latest.layout_symbol["text-variable-anchor-offset"],
        "text-variable-anchor-offset",
      ),
    ).toEqual([])
    cleanup()
    render(
      <InputSpec
        fieldName="type"
        fieldSpec={latest.projection.type as StyleFieldSpec}
        value={["mercator", "globe", 0.5]}
        onChange={onChange}
      />,
    )
    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Projection blend",
      }),
      {
        target: {
          value: "0.8",
        },
      },
    )
    expect(onChange).toHaveBeenLastCalledWith("type", ["mercator", "globe", 0.8])
  })
})
describe("muse-regressions", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("renders variable anchor offsets without inline JSON", () => {
    const onChange = vi.fn()
    render(
      <InputSpec
        onChange={onChange}
        fieldName="text-variable-anchor-offset"
        fieldSpec={latestScenario.layout_symbol["text-variable-anchor-offset"] as StyleFieldSpec}
        value={["top", [0, 2]]}
      />,
    )
    expect(screen.getByRole("button", { name: "Add anchor" })).toBeTruthy()
    expect(screen.queryByText("JSON editor")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Remove anchor" }))
    expect(onChange).toHaveBeenCalledWith("text-variable-anchor-offset", undefined)
  })
})
