// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { validateSpecValue, maplibreStyleSpec as latest } from "../../../index"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import LayerEditorFilter from "./LayerEditorFilter"

vi.mock("../../i18n", () => ({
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
  Trans: ({ children }: any) => children,
  withTranslation: () => (C: any) => (props: any) => <C {...props} t={(key: string) => key} />,
}))
describe("spec-alignment", () => {
  function chooseOption(label: string, value: string) {
    fireEvent.click(
      screen.getByRole("combobox", {
        name: label,
      }),
    )
    fireEvent.keyDown(
      screen.getByRole("option", {
        name: value,
      }),
      {
        key: "Enter",
      },
    )
  }
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("commits geometry filters through the layer Data editor with filter validation", () => {
    const onChange = vi.fn()
    const layer: any = {
      id: "area",
      type: "fill",
      source: "data",
      filter: ["==", ["geometry-type"], "Polygon"],
    }
    render(
      <LayerEditorFilter layer={layer} vectorLayers={{}} errors={{}} onChangeProperty={onChange} />,
    )
    chooseOption("几何类型", "线")
    expect(onChange).toHaveBeenLastCalledWith(null, "filter", [
      "==",
      ["geometry-type"],
      "LineString",
    ])
    expect(screen.queryByRole("alert")).toBeNull()
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat()).toEqual([])
    expect(
      validateSpecValue(onChange.mock.calls.at(-1)![2], latest.layer.filter, "filter"),
    ).toEqual([])
  })
})
