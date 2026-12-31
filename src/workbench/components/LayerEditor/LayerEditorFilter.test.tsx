// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import type { LayerSpecification } from "maplibre-gl"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { validateSpecValue, maplibreStyleSpec as latest } from "../../../index"
import type { VectorLayers } from "../../lib/layer-fields"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import FilterBuilder from "../FilterBuilder"
import { FilterPopover } from "./FilterPopover"
import LayerEditorFilter from "./LayerEditorFilter"

const { t } = vi.hoisted(() => ({
  t: (key: string, params?: Record<string, unknown>) =>
    params ? key.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params[k] ?? "")) : key,
}))

vi.mock("../../i18n", () => ({
  default: {
    t,
  },
}))
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t,
    i18n: {
      dir: () => "ltr",
    },
  }),
  Trans: ({ children }: { children?: ReactNode }) => children,
  withTranslation:
    () =>
    <P extends object>(C: ComponentType<P & { t: (key: string, params?: Record<string, unknown>) => string }>) =>
    (props: P) => <C {...props} t={t} />,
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
  it("switches filter views without modifying conditions and changes only the selected operator", async () => {
    const onChange = vi.fn()
    const layer: LayerSpecification = {
      id: "tram", type: "line", source: "blocks", filter: ["all", ["==", "kind", "tram"]],
    }
    render(<FilterPopover layer={layer} errors={{}} onChangeProperty={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: /Filter/ }))
    expect(screen.getByRole("tab", { name: "Visual", selected: true })).toBeTruthy()
    fireEvent.click(screen.getByRole("tab", { name: "JSON" }))
    expect(screen.getByRole("tabpanel", { name: "JSON" })).toBeTruthy()
    fireEvent.click(screen.getByRole("tab", { name: "Visual" }))
    expect((await screen.findByRole("combobox", { name: "Match mode" }, { timeout: 10000 })).textContent).toContain("Match all")
    expect(onChange).not.toHaveBeenCalled()
    chooseOption("Match mode", "Match none")
    expect(onChange).toHaveBeenCalledExactlyOnceWith(null, "filter", ["none", ["==", "kind", "tram"]])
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
    chooseOption("Geometry type", "Line")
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
      const field = await screen.findByRole("combobox", { name: "Field" })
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
  expect(screen.queryByText(/Argument 1/)).toBeNull()
  const input = screen.getByLabelText("class =")
  fireEvent.change(input, { target: { value: "rail" } })
  fireEvent.blur(input)
  expect(onChange).toHaveBeenCalledWith(null, "filter", [
    "all", ["==", ["get", "class"], "rail"], [">=", ["coalesce", ["get", "level"], 0], 2],
  ])
  cleanup()
})

describe("shared filter builder", () => {
  afterEach(cleanup)
  const rank = (n: number) => ["<=", ["get", "rank"], n]
  const step = ["step", ["zoom"], rank(2), 6, rank(4), 7, rank(5), 8, rank(9), 10, [">=", ["get", "rank"], 1]]
  const town = ["==", ["get", "class"], "town"]
  const filter = ["all", town, step]

  it("shows full zoom intervals and comparison operands and preserves the remaining stops on removal", () => {
    const onChange = vi.fn()
    render(<FilterBuilder value={filter} onChange={onChange} />)
    expect(screen.getByRole("columnheader", { name: "Filter condition" })).toBeTruthy()
    for (const name of ["z < 6 rank ≤ 2", "6 ≤ z < 7 rank ≤ 4", "7 ≤ z < 8 rank ≤ 5", "8 ≤ z < 10 rank ≤ 9", "z ≥ 10 rank ≥ 1"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy()
    }
    fireEvent.click(screen.getByRole("button", { name: "7 ≤ z < 8 rank ≤ 5" }))
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Branch actions" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove interval" }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith(["all", town, [...step.slice(0, 5), ...step.slice(7)]])
  })

  it("keeps the original tree when adding an interval and when entering advanced mode", () => {
    const onChange = vi.fn()
    render(<FilterBuilder value={filter} onChange={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: "Add interval" }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith(["all", town, [...step, 11, step.at(-1)]])
    fireEvent.click(screen.getByRole("button", { name: "Edit full expression" }))
    expect(screen.queryByRole("button", { name: "Delete expression" })).toBeNull()
    fireEvent.click(screen.getByText("Configure rules · All conditions match"))
    expect(screen.queryByText("Style value")).toBeNull()
    expect(screen.getByText("rank ≤ 5")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Back to conditions" }))
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it("preserves expression syntax and nested branches in GeoJSON", () => {
    const onChange = vi.fn()
    const branch = ["match", ["get", "kind"], ["a", "b"], true, false]
    const nested = ["!", ["any", branch, ["has", "disabled"]]]
    render(<FilterBuilder source value={["all", town, nested]} onChange={onChange} />)
    expect(screen.getByRole("button", { name: "a, b Keep feature" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Otherwise Exclude feature" })).toBeTruthy()
    expect(screen.getAllByRole("combobox", { name: "Field" }).map(input => (input as HTMLInputElement).value)).toContain("disabled")
    const input = screen.getByLabelText("class =")
    fireEvent.change(input, {target: {value: "city"}})
    fireEvent.blur(input)
    expect(onChange).toHaveBeenCalledExactlyOnceWith(["all", ["==", ["get", "class"], "city"], nested])
  })

  it("edits one interval at a time and splits it without changing its predicate", () => {
    const onChange = vi.fn()
    render(<FilterBuilder value={filter} onChange={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: "7 ≤ z < 8 rank ≤ 5" }))
    expect(screen.getByLabelText("Start zoom")).toHaveProperty("value", "7")
    fireEvent.click(screen.getByRole("button", { name: "8 ≤ z < 10 rank ≤ 9" }))
    const editor = screen.getByLabelText("Start zoom")
    expect(editor).toHaveProperty("value", "8")
    expect(editor.closest("tr")?.previousElementSibling?.textContent).toContain("rank ≤ 9")
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Branch actions" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Insert after" }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith(["all", town, [...step.slice(0,9), 9, rank(9), ...step.slice(9)]])
  })

  it("moves, copies and groups expressions without flattening their operands", () => {
    const onChange = vi.fn()
    render(<FilterBuilder value={filter} onChange={onChange} />)
    for (const action of ["Move down", "Duplicate condition", "Wrap in group"]) {
      fireEvent.click(screen.getByRole("button", { name: "More actions · 1" }))
      fireEvent.click(screen.getByRole("menuitem", { name: action }))
    }
    expect(onChange.mock.calls).toEqual([
      [["all", step, town]], [["all", town, town, step]], [["all", ["all", town], step]],
    ])
  })

  it("keeps typed membership values and hides zoom creation for sources", () => {
    const onChange = vi.fn()
    const member = ["in", ["get", "code"], ["literal", [1, "001", "a,b"]]]
    render(<FilterBuilder source value={member} onChange={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: "Remove array item 001" }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith(["in", ["get", "code"], ["literal", [1, "a,b"]]])
    fireEvent.click(screen.getByRole("button", { name: "More condition types" }))
    expect(screen.queryByRole("menuitem", { name: "By zoom level" })).toBeNull()
    expect(screen.getByRole("menuitem", { name: "Match by field" })).toBeTruthy()
  })

  it("edits the final case fallback separately from the preceding branch", () => {
    const onChange = vi.fn()
    const condition = ["case", ["has", "name"], true, town, false, true]
    render(<FilterBuilder source value={condition} onChange={onChange} />)
    expect(screen.getByRole("button", { name: "class = town Exclude feature" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Otherwise Keep feature" }))
    fireEvent.click(screen.getByRole("switch", { name: "Keep feature" }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith([...condition.slice(0, -1), false])
  })

  it("adds groups to a boolean filter without dropping false", () => {
    const onChange = vi.fn()
    render(<FilterBuilder source value={false} onChange={onChange} />)
    expect(screen.getByText("No features")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "More condition types" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Add condition group" }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith(["all", false, ["all", ["==", ["get", "name"], ""]]])
  })
})
