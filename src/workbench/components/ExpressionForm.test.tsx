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
import ExpressionProperty from "./_ExpressionProperty"
import { ExpressionForm } from "./ExpressionForm"

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (s: string) => s, i18n: { dir: () => "ltr" } }),
}))
vi.mock("../i18n", () => ({ default: { t: (s: string) => s } }))
afterEach(cleanup)

const spec = latest.paint_hillshade["hillshade-exaggeration"]
const original = ["interpolate", ["linear"], ["zoom"], 12, 0.5, 17, 0.3]
function fixture(value: any, fieldSpec: any = spec, fieldName = "hillshade-exaggeration") {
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
it("edits imported zoom interpolation without converting or mutating it", () => {
  const commit = fixture(original)
  expect(commit).not.toHaveBeenCalled()
  expect((screen.getByRole("textbox", { name: "阈值 1" }) as HTMLInputElement).value).toBe("12")
  fireEvent.change(screen.getByRole("textbox", { name: "输出值 1" }), { target: { value: "0.7" } })
  const result = commit.mock.calls.at(-1)![0]
  expect(result).toEqual(["interpolate", ["linear"], ["zoom"], 12, 0.7, 17, 0.3])
  expect(original[4]).toBe(0.5)
  const parsed = createPropertyExpression(result, "hillshade-exaggeration", spec as any)
  expect(parsed.result).toBe("success")
  if (parsed.result === "success") expect(parsed.value.evaluate({ zoom: 14.5 })).toBeCloseTo(0.5)
  expect(document.querySelector("details")?.open).toBe(false)
})
it.each([10, 12])(
  "keeps invalid threshold %s editable while rejecting map updates",
  (threshold) => {
    const commit = fixture(original)
    fireEvent.change(screen.getByRole("textbox", { name: "阈值 2" }), {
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
    fireEvent.change(screen.getByRole("textbox", { name: "阈值 2" }), { target: { value: "18" } })
    expect(commit.mock.calls.at(-1)![0][5]).toBe(18)
    expect(screen.queryByRole("alert")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "添加分段" }))
    expect(commit.mock.calls.at(-1)![0].slice(-2)).toEqual([19, 0.3])
    fireEvent.click(screen.getAllByRole("button", { name: "删除分段" })[2])
    expect(commit.mock.calls.at(-1)![0]).toHaveLength(7)
  },
)
it.each([
  ["step", ["step", ["zoom"], 0.1, 10, 0.5, 15, 0.8], "输出值 1", 0.6, 4],
  ["match", ["match", ["get", "class"], ["a", "b"], 0.5, "c", 0.7, 0.1], "输出值 1", 0.6, 3],
  ["case", ["case", ["==", ["get", "kind"], "a"], 0.5, 0.1], "输出值 1", 0.6, 2],
])("preserves %s inputs and branches when editing an output", (_, value, label, next, index) => {
  const commit = fixture(value, latest.paint_circle["circle-opacity"], "circle-opacity")
  fireEvent.change(screen.getByRole("textbox", { name: label as string }), {
    target: { value: String(next) },
  })
  const expected = structuredClone(value) as any[]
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
  fireEvent.change(screen.getByRole("textbox", { name: "固定值 2" }), { target: { value: "font" } })
  fireEvent.blur(screen.getByRole("textbox", { name: "固定值 2" }))
  expect(commit).toHaveBeenCalledWith(["literal", ["get", "font"]])
})
it("renders modern expressions for every supported layer property without emitting changes", () => {
  let total = 0,
    modern = 0
  const types = new Set<string>()
  for (const [group, fields] of Object.entries(latest)) {
    if (!/^(paint|layout)_/.test(group)) continue
    types.add(group.replace(/^(paint|layout)_/, ""))
    for (const [key, field] of Object.entries(fields as any) as [string, any][]) {
      total++
      if (!field.expression) continue
      const fallback = findDefaultFromSpec(field)
      let value: any = field.default
      if (field.expression.parameters.includes("zoom")) {
        try {
          value = styleFunction.convertFunction(
            {
              stops: [
                [0, fallback],
                [10, fallback],
              ],
            },
            field,
          )
        } catch {
          continue
        }
      } else value = ["literal", fallback]
      if (validateSpecValue(value, field, key, group.split("_")[0]).length) continue
      const commit = vi.fn()
      const markup = renderToStaticMarkup(
        <ExpressionForm value={value} spec={field} onChange={commit} />,
      )
      expect(markup, key).not.toContain("<textarea")
      expect(markup.length, key).toBeGreaterThan(0)
      expect(commit).not.toHaveBeenCalled()
      modern++
    }
  }
  expect(total).toBe(146)
  expect(types.size).toBeGreaterThanOrEqual(9)
  expect(modern).toBeGreaterThan(90)
})

it("validates nested variable expressions in the full property context", async () => {
  const value = [
    "let",
    "size",
    ["get", "height"],
    ["interpolate", ["exponential", 1.5], ["var", "size"], 0, 2, 100, 10],
  ]
  const commit = fixture(value, latest.paint_circle["circle-radius"], "circle-radius")
  const details = screen.getByText("设置规则 · 定义变量").closest("details")!
  details.open = true
  fireEvent(details, new Event("toggle"))
  await screen.findByRole("textbox", { name: "输出值 1" })
  fireEvent.change(screen.getByRole("textbox", { name: "输出值 1" }), { target: { value: "3" } })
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
  fireEvent.click(screen.getAllByRole("button", { name: "添加值" })[0])
  expect(commit.mock.calls.at(-1)![0][2]).toEqual(["literal", [1, 2, 2]])
})
it("does not offer resizing for fixed-length arrays", () => {
  render(
    <ExpressionForm
      value={["literal", [1, 2]]}
      spec={{ type: "array", value: "number", length: 2 }}
      onChange={vi.fn()}
    />,
  )
  expect(screen.queryByRole("button", { name: "添加值" })).toBeNull()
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
  ;(result[1] as any[])[1][2] = 2
  expect(commit).toHaveBeenLastCalledWith(result)
  fireEvent.change(controls[1], { target: { value: "bridge" } })
  fireEvent.blur(controls[1])
  ;(result[1] as any[])[2][2] = "bridge"
  expect(commit).toHaveBeenLastCalledWith(result)
  fireEvent.click(screen.getByRole("button", { name: "添加条件" }))
  expect(commit.mock.calls.at(-1)![0][1]).toHaveLength(4)
  fireEvent.click(screen.getByRole("button", { name: "删除条件 3" }))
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
  fireEvent.click(screen.getAllByRole("button", { name: "下移规则" })[0])
  expect(commit).toHaveBeenLastCalledWith(["case", second, 0.8, first, 0.5, 0.1])
  fireEvent.click(screen.getAllByRole("button", { name: "添加条件" })[1])
  expect(commit.mock.calls.at(-1)![0][3]).toEqual(["all", first, ["==", ["get", "class"], ""]])
  fireEvent.click(screen.getAllByRole("button", { name: "删除规则" })[0])
  expect(commit.mock.calls.at(-1)![0]).toHaveLength(4)
})

it("keeps nested styles collapsed until opened and preserves the surrounding match", async () => {
  const value = ["match", ["get", "class"], "park", ["case", ["has", "name"], 0.5, 0.7], 0.1]
  const commit = fixture(value, latest.paint_circle["circle-opacity"], "circle-opacity")
  expect(screen.queryByRole("button", { name: "添加条件" })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "编辑输出值 1" }))
  const output = await screen.findByRole("textbox", { name: "输出值 1" })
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
  expect(screen.queryByRole("textbox", { name: "匹配值 1 1" })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "编辑分类 1" }))
  const input = screen.getByRole("textbox", { name: "匹配值 1 1" })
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
  fireEvent.click(screen.getByRole("combobox", { name: "几何类型" }))
  fireEvent.keyDown(screen.getByRole("option", { name: /^点$/ }), { key: "Enter" })
  expect(onChange).toHaveBeenLastCalledWith(value.map((v) => (v === "Polygon" ? "Point" : v)))
})

it("preserves unknown geometry comparison values in the advanced form", () => {
  const onChange = vi.fn()
  render(<ExpressionForm value={["==", ["geometry-type"], ["get", "type"]]} onChange={onChange} />)
  expect(screen.queryByRole("combobox", { name: "几何类型" })).toBeNull()
  expect(onChange).not.toHaveBeenCalled()
})

const paths = ((globalThis as any).process.env.MUSE_EXPRESSION_AUDIT_FILES ?? "")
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
      for (const layer of style.layers) {
        counts[layer.type] = (counts[layer.type] ?? 0) + 1
        for (const kind of ["paint", "layout"]) {
          for (const [key, value] of Object.entries(layer[kind] ?? {})) {
            fields++
            if (!isExpression(value)) continue
            const spec = (latest as any)[`${kind}_${layer.type}`]?.[key]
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
