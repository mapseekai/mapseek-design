// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import type { LayerSpecification } from "maplibre-gl"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { validateSpecValue, maplibreStyleSpec as latest } from "../../../index"
import type { VectorLayers } from "../../lib/layer-fields"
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
  Trans: ({ children }: { children?: ReactNode }) => children,
  withTranslation:
    () =>
    <P extends object>(C: ComponentType<P & { t: (key: string) => string }>) =>
    (props: P) => <C {...props} t={(key: string) => key} />,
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
    const layer: LayerSpecification = {
      id: "area",
      type: "fill",
      source: "data",
      filter: ["==", ["geometry-type"], "Polygon"],
    }
    render(
      <LayerEditorFilter layer={layer} errors={{}} onChangeProperty={onChange} />,
    )
    chooseOption("几何类型", "线")
    expect(onChange).toHaveBeenLastCalledWith(null, "filter", [
      "==",
      ["geometry-type"],
      "LineString",
    ])
    expect(screen.queryByRole("alert")).toBeNull()
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat()).toEqual([])
    const lastCall = onChange.mock.calls.at(-1)
    if (!lastCall) throw new Error("Expected onChange call")
    expect(validateSpecValue(lastCall[2], latest.layer.filter, "filter")).toEqual([])
  })


  it.each(["legacy", "expression"] as const)(
    "offers fields only from the selected source in the %s filter",
    async (mode) => {
      const filter = mode === "legacy" ? (["==", "", ""] as const) : (["has", ""] as const)
      const layer: LayerSpecification = {
        id: "roads",
        type: "line",
        source: "A",
        "source-layer": "roads",
        filter: [...filter],
      }
      const fromA = [JSON.stringify(["A", "roads"]), { onlyA: {} }] as const
      const fromB = [JSON.stringify(["B", "roads"]), { onlyB: {} }] as const
      const vectorLayers = Object.fromEntries<VectorLayers[string]>(
        mode === "legacy" ? [fromA, fromB] : [fromB, fromA],
      )
      useEditorUiStore.setState({
        sources: {
          A: { type: "vector", tiles: [], layers: ["roads"], fields: { roads: ["schemaA"] } },
          B: { type: "vector", tiles: [], layers: ["roads"] },
        },
        vectorLayers,
      })
      render(<LayerEditorFilter layer={layer} errors={{}} onChangeProperty={vi.fn()} />)
      if (mode === "expression") fireEvent.click(screen.getByText("设置规则 · 字段存在"))
      const field = await screen.findByRole("combobox", { name: mode === "legacy" ? "key" : "字段名称" })
      fireEvent.focus(field)
      fireEvent.keyDown(field, { key: "ArrowDown" })
      expect(await screen.findByRole("option", { name: "onlyA" })).toBeTruthy()
      expect(screen.getByRole("option", { name: "schemaA" })).toBeTruthy()
      expect(screen.queryByRole("option", { name: "onlyB" })).toBeNull()
    },
  )
})

it("edits a comparison without rewriting the fallback or its sibling predicates", () => {
  const onChange = vi.fn()
  const layer: LayerSpecification = {
    id: "lift2", type: "line", source: "tiles", "source-layer": "transportation",
    filter: ["all", ["==", ["get", "class"], "lift"], [">=", ["coalesce", ["get", "level"], 0], 2]],
  }
  render(<LayerEditorFilter layer={layer} errors={{}} onChangeProperty={onChange} />)
  expect(screen.getByText("Match all")).toBeTruthy()
  expect(screen.getByText("Default value 0")).toBeTruthy()
  expect(screen.queryByText(/参数 1/)).toBeNull()
  const input = screen.getByLabelText("class =")
  fireEvent.change(input, { target: { value: "rail" } })
  fireEvent.blur(input)
  expect(onChange).toHaveBeenCalledWith(null, "filter", [
    "all", ["==", ["get", "class"], "rail"], [">=", ["coalesce", ["get", "level"], 0], 2],
  ])
  cleanup()
})
