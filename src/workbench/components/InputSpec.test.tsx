// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { latest as latestScenario } from "@maplibre/maplibre-gl-style-spec"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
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
  it("renders a control for variable anchor offsets", async () => {
    render(
      <InputSpec
        fieldName="text-variable-anchor-offset"
        fieldSpec={latestScenario.layout_symbol["text-variable-anchor-offset"] as StyleFieldSpec}
        value={["top", [0, 2]]}
      />,
    )
    await waitForJsonEditor()
  })
})
