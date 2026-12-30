import { readFileSync } from "node:fs"
import {
  createPropertyExpression,
  isExpression,
  function as styleFunction,
} from "@maplibre/maplibre-gl-style-spec"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { renderToStaticMarkup } from "react-dom/server"
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import {
  findDefaultFromSpec,
  validateSpecValue,
  maplibreStyleSpec as latest,
} from "../../index"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import type { StyleFieldSpec, StyleSpecRoot } from "../../style-spec-types"
import ExpressionProperty from "./_ExpressionProperty"
import { ExpressionForm } from "./ExpressionForm"

const { t } = vi.hoisted(() => ({
  t: (key: string, params?: Record<string, unknown>) =>
    params ? key.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params[k] ?? "")) : key,
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t, i18n: { dir: () => "ltr" } }),
}))
vi.mock("../i18n", () => ({ default: { t } }))
afterEach(cleanup)

const spec = latest.paint_hillshade["hillshade-exaggeration"]
const original = ["interpolate", ["linear"], ["zoom"], 12, 0.5, 17, 0.3]
function lastCallArray(commit: ReturnType<typeof vi.fn>): unknown[] {
  const call = commit.mock.calls.at(-1)
  if (!call || !Array.isArray(call[0])) {
    throw new Error("Expected array commit payload")
  }
  return call[0]
}
function fixture(
  value: unknown,
  fieldSpec: StyleFieldSpec = spec,
  fieldName = "hillshade-exaggeration",
) {
  const commit = vi.fn()
  function Fixture() {
    const [current, setCurrent] = useState(value)
    return (
      <ExpressionProperty
        fieldName={fieldName}
        fieldType="paint"
        fieldSpec={fieldSpec}
        value={current}
        onChange={(next) => {
          commit(next)
          setCurrent(next)
        }}
      />
    )
  }
  render(<Fixture />)
  return commit
}
it("keeps the advanced filter table labelled and expands a predicate beneath its threshold", () => {
  const onChange = vi.fn()
  const rank = (n: number) => ["<=", ["get", "rank"], n]
  const value = ["step", ["zoom"], rank(2), 5, rank(2), 6, rank(4), 7, rank(5),
    8, rank(9), 10, [">=", ["get", "rank"], 1], 11, [">=", ["get", "rank"], 1]]
  render(<ExpressionForm spec={{ type: "filter" }} value={value} onChange={onChange} />)
  const table = screen.getByRole<HTMLTableElement>("table", { name: "By zoom level" })
  expect(table.caption).toBeNull()
  expect(table.tBodies[0].rows).toHaveLength(6)
  const trigger = screen.getByRole("button", { name: "Edit output value 3" })
  fireEvent.click(trigger)
  const detail = trigger.closest("tr")?.nextElementSibling
  expect(detail?.querySelector("td")?.colSpan).toBe(3)
  const input = screen.getByRole("textbox", { name: "rank ≤" })
  expect(detail?.contains(input)).toBe(true)
  expect(input).toHaveProperty("value", "5")
  expect(screen.getByRole("combobox", { name: "Field" })).toHaveProperty("value", "rank")
  expect(screen.getByRole("combobox", { name: "Operator" }).textContent).toContain("≤")
  expect(onChange).not.toHaveBeenCalled()
  fireEvent.change(input, { target: { value: "8" } })
  expect(onChange).toHaveBeenCalledExactlyOnceWith(value.map((item, i) => i === 8 ? rank(8) : item))
  const next = screen.getByRole("button", { name: "Edit output value 4" })
  fireEvent.click(next)
  expect(trigger.getAttribute("aria-expanded")).toBe("false")
  expect(screen.getByRole("textbox", { name: "rank ≤" })).toHaveProperty("value", "9")
  fireEvent.click(next)
  expect(screen.queryByRole("textbox", { name: "rank ≤" })).toBeNull()
})

it("opens a zoom default directly and writes only the default comparison", () => {
  const onChange = vi.fn()
  const value = ["step", ["zoom"], ["<=", ["get", "rank"], 2], 6, ["<=", ["get", "rank"], 4]]
  render(<ExpressionForm spec={{ type: "filter" }} value={value} onChange={onChange} />)
  fireEvent.click(screen.getByRole("button", { name: "Default value · rank ≤ 2" }))
  expect(screen.getByRole("combobox", { name: "Field" })).toHaveProperty("value", "rank")
  const input = screen.getByRole("textbox", { name: "rank ≤" })
  expect(input).toHaveProperty("value", "2")
  expect(onChange).not.toHaveBeenCalled()
  fireEvent.change(input, { target: { value: "3" } })
  expect(onChange).toHaveBeenCalledExactlyOnceWith(value.map((item, i) => i === 2 ? ["<=", ["get", "rank"], 3] : item))
})

it.each([
  ["Other property values", ["match", ["get", "kind"], "city", true]],
  ["Otherwise", ["case", ["has", "name"], true]],
] as const)("edits %s after one click without changing other branches", (label, prefix) => {
  const onChange = vi.fn()
  const value = [...prefix, ["==", ["get", "class"], "true"]]
  render(<ExpressionForm spec={{ type: "filter" }} value={value} onChange={onChange} />)
  fireEvent.click(screen.getByRole("button", { name: label + ' · class = "true"' }))
  const input = screen.getByRole("textbox", { name: "class =" })
  expect(input).toHaveProperty("value", "true")
  fireEvent.change(input, { target: { value: "town" } })
  fireEvent.blur(input)
  expect(onChange).toHaveBeenCalledExactlyOnceWith([...prefix, ["==", ["get", "class"], "town"]])
})

it("exposes nested and negated comparisons directly when a filter rule opens", () => {
  const onChange = vi.fn()
  const value = ["all", ["==", ["get", "class"], "town"], ["!", ["any", ["has", "hidden"], [">", ["get", "rank"], 8]]]]
  render(<ExpressionForm spec={{ type: "filter" }} value={value} onChange={onChange} />)
  fireEvent.click(screen.getByRole("button", { name: "Value · All conditions match" }))
  expect(screen.getByRole("textbox", { name: "class =" })).toHaveProperty("value", "town")
  fireEvent.change(screen.getByRole("textbox", { name: "rank >" }), { target: { value: "7" } })
  expect(onChange).toHaveBeenCalledExactlyOnceWith(["all", value[1], ["!", ["any", ["has", "hidden"], [">", ["get", "rank"], 7]]]])
})

it("edits imported zoom interpolation without converting or mutating it", () => {
  const commit = fixture(original)
  expect(commit).not.toHaveBeenCalled()
  expect(screen.getByLabelText<HTMLInputElement>("Threshold 1", { selector: "input" }).value).toBe("12")
  fireEvent.change(screen.getByLabelText("Output value 1", { selector: "input" }), { target: { value: "0.7" } })
  const result = commit.mock.calls.at(-1)?.[0]
  expect(result).toEqual(["interpolate", ["linear"], ["zoom"], 12, 0.7, 17, 0.3])
  expect(original[4]).toBe(0.5)
  const parsed = createPropertyExpression(
    result,
    "hillshade-exaggeration",
    spec as unknown as Parameters<typeof createPropertyExpression>[2],
  )
  expect(parsed.result).toBe("success")
  if (parsed.result === "success") expect(parsed.value.evaluate({ zoom: 14.5 })).toBeCloseTo(0.5)
  expect(screen.getByRole("button", { name: "Advanced expression" }).getAttribute("aria-expanded")).toBe("false")
})
it.each([10, 12])(
  "keeps invalid threshold %s editable while rejecting map updates",
  (threshold) => {
    const commit = fixture(original)
    fireEvent.change(screen.getByRole("textbox", { name: "Threshold 2" }), {
      target: { value: String(threshold) },
    })
    expect(commit).not.toHaveBeenCalled()
    expect(Object.keys(useEditorUiStore.getState().draftErrors).length).toBeGreaterThan(0)
    expect(screen.getByRole("alert").textContent).toBe(
      "Stop thresholds must increase without duplicates.",
    )
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat().join(" ")).toMatch(
      /ascending/,
    )
    fireEvent.change(screen.getByRole("textbox", { name: "Threshold 2" }), { target: { value: "18" } })
    expect(lastCallArray(commit)[5]).toBe(18)
    expect(screen.queryByRole("alert")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Add interval" }))
    expect(lastCallArray(commit).slice(-2)).toEqual([19, 0.3])
    fireEvent.click(screen.getAllByRole("button", { name: "Remove interval" })[2])
    expect(lastCallArray(commit)).toHaveLength(7)
  },
)
it.each([
  ["step", ["step", ["zoom"], 0.1, 10, 0.5, 15, 0.8], "Output value 1", 0.6, 4],
  ["match", ["match", ["get", "class"], ["a", "b"], 0.5, "c", 0.7, 0.1], "Output value 1", 0.6, 3],
  ["case", ["case", ["==", ["get", "kind"], "a"], 0.5, 0.1], "Output value 1", 0.6, 2],
])("preserves %s inputs and branches when editing an output", (_, value, label, next, index) => {
  const commit = fixture(value, latest.paint_circle["circle-opacity"], "circle-opacity")
  fireEvent.change(screen.getByRole("textbox", { name: label as string }), {
    target: { value: String(next) },
  })
  const expected = structuredClone(value) as unknown[]
  expected[index as number] = next
  expect(commit).toHaveBeenLastCalledWith(expected)
})
it("keeps literal arrays literal even when their first element names an operator", () => {
  const commit = vi.fn()
  render(
    <ExpressionForm
      value={["literal", ["get", "zoom"]]}
      spec={{ type: "array", value: "string" }}
      onChange={commit}
    />,
  )
  fireEvent.change(screen.getByRole("textbox", { name: "Literal value 2" }), { target: { value: "font" } })
  fireEvent.blur(screen.getByRole("textbox", { name: "Literal value 2" }))
  expect(commit).toHaveBeenCalledWith(["literal", ["get", "font"]])
})
type PropertyExample = { key: string; field: StyleFieldSpec; value: unknown }

function expressionExamples() {
  let total = 0
  const groups: { group: string; entries: PropertyExample[] }[] = []
  const types = new Set<string>()
  for (const [group, fields] of Object.entries(latest)) {
    if (!/^(paint|layout)_/.test(group)) continue
    types.add(group.replace(/^(paint|layout)_/, ""))
    const entries: PropertyExample[] = []
    for (const [key, field] of Object.entries(fields as Record<string, StyleFieldSpec>)) {
      total++
      if (!field.expression) continue
      const fallback = findDefaultFromSpec(field)
      let value: unknown = field.default
      if (field.expression.parameters?.includes("zoom")) {
        try {
          value = styleFunction.convertFunction(
            {
              stops: [
                [0, fallback],
                [10, fallback],
              ],
            },
            field as unknown as Parameters<typeof styleFunction.convertFunction>[1],
          )
        } catch {
          continue
        }
      } else value = ["literal", fallback]
      if (validateSpecValue(value, field, key, group.split("_")[0]).length) continue
      entries.push({ key, field, value })
    }
    if (entries.length) groups.push({ group, entries })
  }
  return { total, types, groups }
}

const examples = expressionExamples()
it("covers the supported layer properties and modern expressions", () => {
  expect(examples.total).toBe(159)
  expect(examples.types.size).toBeGreaterThanOrEqual(9)
  expect(examples.groups.reduce((sum, group) => sum + group.entries.length, 0)).toBeGreaterThan(90)
})

it.each(examples.groups)("renders modern expressions for $group without emitting changes", ({ entries }) => {
  for (const { key, field, value } of entries) {
    const commit = vi.fn()
    const markup = renderToStaticMarkup(
      <ExpressionForm value={value} spec={field} onChange={commit} />,
    )
    expect(markup, key).not.toContain("<textarea")
    expect(markup.length, key).toBeGreaterThan(0)
    expect(commit).not.toHaveBeenCalled()
  }
})

it("validates nested variable expressions in the full property context", async () => {
  const value = [
    "let",
    "size",
    ["get", "height"],
    ["interpolate", ["exponential", 1.5], ["var", "size"], 0, 2, 100, 10],
  ]
  const commit = fixture(value, latest.paint_circle["circle-radius"], "circle-radius")
  fireEvent.click(screen.getByRole("button", { name: "Configure rules · Define variable" }))
  await screen.findByRole("textbox", { name: "Output value 1" })
  fireEvent.change(screen.getByRole("textbox", { name: "Output value 1" }), { target: { value: "3" } })
  expect(commit).toHaveBeenLastCalledWith([
    "let",
    "size",
    ["get", "height"],
    ["interpolate", ["exponential", 1.5], ["var", "size"], 0, 3, 100, 10],
  ])
})
it("edits literal array values inside step outputs and preserves their wrappers", () => {
  const value = ["step", ["zoom"], ["literal", [1, 2]], 10, ["literal", [2, 3]]]
  const commit = fixture(value, latest.paint_line["line-dasharray"], "line-dasharray")
  fireEvent.click(screen.getAllByRole("button", { name: "Add value" })[0])
  expect(lastCallArray(commit)[2]).toEqual(["literal", [1, 2, 2]])
})
it("does not offer resizing for fixed-length arrays", () => {
  render(
    <ExpressionForm
      value={["literal", [1, 2]]}
      spec={{ type: "array", value: "number", length: 2 }}
      onChange={vi.fn()}
    />,
  )
  expect(screen.queryByRole("button", { name: "Add value" })).toBeNull()
})

it("edits conditions as typed fields without changing the remaining rule or fallback", () => {
  const value = [
    "case",
    ["any", ["==", ["get", "intermittent"], 1], ["==", ["get", "brunnel"], "tunnel"]],
    "#aaccee",
    "#bbddff",
  ]
  const commit = fixture(value, latest.paint_fill["fill-color"], "fill-color")
  const controls = screen.getAllByRole("textbox", { name: "Value" })
  fireEvent.change(controls[0], { target: { value: "2" } })
  const result = structuredClone(value)
  const anyBranches = result[1] as [string, [string, unknown, unknown], [string, unknown, unknown]]
  anyBranches[1][2] = 2
  expect(commit).toHaveBeenLastCalledWith(result)
  fireEvent.change(controls[1], { target: { value: "bridge" } })
  fireEvent.blur(controls[1])
  anyBranches[2][2] = "bridge"
  expect(commit).toHaveBeenLastCalledWith(result)
  fireEvent.click(screen.getByRole("button", { name: "Add condition" }))
  expect(lastCallArray(commit)[1]).toHaveLength(4)
  fireEvent.click(screen.getByRole("button", { name: "Delete condition 3" }))
  expect(commit).toHaveBeenLastCalledWith(result)
})

it("adds conditions to a single rule and changes rule priority without losing outputs", () => {
  const first = ["==", ["get", "class"], "park"]
  const second = ["has", "name"]
  const commit = fixture(
    ["case", first, 0.5, second, 0.8, 0.1],
    latest.paint_circle["circle-opacity"],
    "circle-opacity",
  )
  fireEvent.click(screen.getAllByRole("button", { name: "Move rule down" })[0])
  expect(commit).toHaveBeenLastCalledWith(["case", second, 0.8, first, 0.5, 0.1])
  fireEvent.click(screen.getAllByRole("button", { name: "Add condition" })[1])
  expect(lastCallArray(commit)[3]).toEqual(["all", first, ["==", ["get", "class"], ""]])
  fireEvent.click(screen.getAllByRole("button", { name: "Delete rule" })[0])
  expect(lastCallArray(commit)).toHaveLength(4)
})

it("keeps nested styles collapsed until opened and preserves the surrounding match", async () => {
  const value = ["match", ["get", "class"], "park", ["case", ["has", "name"], 0.5, 0.7], 0.1]
  const commit = fixture(value, latest.paint_circle["circle-opacity"], "circle-opacity")
  expect(screen.queryByRole("button", { name: "Add condition" })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Edit output value 1" }))
  const output = await screen.findByRole("textbox", { name: "Output value 1" })
  expect(output.closest("td")?.getAttribute("colspan")).toBe("3")
  fireEvent.change(output, { target: { value: "0.6" } })
  expect(commit).toHaveBeenLastCalledWith([
    "match",
    ["get", "class"],
    "park",
    ["case", ["has", "name"], 0.6, 0.7],
    0.1,
  ])
})

it("opens multi-value categories at full row width and preserves label types", () => {
  const value = ["match", ["get", "rank"], [1, 2], 0.5, 0.1]
  const commit = fixture(value, latest.paint_circle["circle-opacity"], "circle-opacity")
  expect(screen.queryByRole("textbox", { name: "Match value 1 1" })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Edit category 1" }))
  const input = screen.getByRole("textbox", { name: "Match value 1 1" })
  expect(input.closest("td")?.getAttribute("colspan")).toBe("3")
  fireEvent.change(input, { target: { value: "3" } })
  expect(commit).toHaveBeenLastCalledWith(["match", ["get", "rank"], [3, 2], 0.5, 0.1])
})

it.each([
  ["==", ["geometry-type"], "Polygon"],
  ["!=", "Polygon", ["geometry-type"]],
])("edits geometry comparisons with named options preserving operand order: %j", (...value) => {
  const onChange = vi.fn()
  render(<ExpressionForm value={value} onChange={onChange} />)
  expect(screen.queryByRole("textbox")).toBeNull()
  fireEvent.click(screen.getByRole("combobox", { name: "Geometry type" }))
  fireEvent.keyDown(screen.getByRole("option", { name: /^Point$/ }), { key: "Enter" })
  expect(onChange).toHaveBeenLastCalledWith(value.map((v) => (v === "Polygon" ? "Point" : v)))
})

it("preserves unknown geometry comparison values in the advanced form", () => {
  const onChange = vi.fn()
  render(<ExpressionForm value={["==", ["geometry-type"], ["get", "type"]]} onChange={onChange} />)
  expect(screen.queryByRole("combobox", { name: "Geometry type" })).toBeNull()
  expect(onChange).not.toHaveBeenCalled()
})

const paths = (
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.MUSE_EXPRESSION_AUDIT_FILES ?? ""
)
  .split(":")
  .filter(Boolean)
it.skipIf(!paths.length)(
  "audits each expression in supplied imported styles without mutation",
  () => {
    for (const path of paths) {
      const style = JSON.parse(readFileSync(path, "utf8"))
      const before = JSON.stringify(style)
      const counts: Record<string, number> = {}
      let fields = 0
      let expressions = 0
      const specRoot = latest as StyleSpecRoot
      for (const layer of style.layers) {
        counts[layer.type] = (counts[layer.type] ?? 0) + 1
        for (const kind of ["paint", "layout"]) {
          for (const [key, value] of Object.entries(layer[kind] ?? {})) {
            fields++
            if (!isExpression(value)) continue
            const groupSpec = specRoot[`${kind}_${layer.type}`] as
              | Record<string, StyleFieldSpec>
              | undefined
            const spec = groupSpec?.[key]
            expect(spec, `${layer.id}/${key}`).toBeTruthy()
            const commit = vi.fn()
            const markup = renderToStaticMarkup(
              <ExpressionForm value={value} spec={spec} onChange={commit} />,
            )
            expect(markup, `${layer.id}/${key}`).not.toContain("<textarea")
            expect(commit).not.toHaveBeenCalled()
            expressions++
          }
        }
      }
      expect(JSON.stringify(style)).toBe(before)
      console.log(
        JSON.stringify({ path, layers: style.layers.length, counts, fields, expressions }),
      )
    }
  },
  60_000,
)
