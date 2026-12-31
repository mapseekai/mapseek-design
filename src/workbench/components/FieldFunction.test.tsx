// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import {
  createPropertyExpression,
  latest as latestScenario,
  function as styleFunction,
} from "@maplibre/maplibre-gl-style-spec"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  validateSpecValue,
  maplibreStyleSpec as latest,
  parsePropertyStyle,
  serializePropertyStyle,
} from "../../index"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import type { StyleFieldSpec } from "../../style-spec-types"
import FieldFunction, { getDataType } from "./FieldFunction"
import { expandPadding } from "./InputSpec"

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
  function evaluate(value: unknown, spec: unknown = radius, properties: Record<string, unknown> = {}) {
    const result = createPropertyExpression(
      value,
      "test",
      spec as Parameters<typeof createPropertyExpression>[2],
    )
    expect(result.result).toBe("success")
    return result.result === "success"
      ? result.value.evaluate(
          { zoom: 0 },
          { type: "Point", properties } as unknown as Parameters<
            typeof result.value.evaluate
          >[1],
        )
      : undefined
  }
  const radius = latest.paint_circle["circle-radius"]

  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })

  const layerProperties = Object.entries(latest).flatMap(([group, values]) =>
    /^(layout|paint)_/.test(group)
      ? Object.entries(values as Record<string, StyleFieldSpec>).map(([key, spec]) => ({
          group,
          key,
          spec,
        }))
      : [],
  )

  const modeButtons = [
    "Zoom range styling",
    "Property styling",
    "Zoom & Property styling",
    "Line gradient styling",
    "JSON",
  ]

  it("covers every available layer property", () => {
    expect(layerProperties).toHaveLength(159)
  })

  it.each(
    layerProperties.flatMap((property) =>
      modeButtons.map((action) => ({ ...property, action })),
    ),
  )("generates a spec-valid value via popover for $group.$key: $action", async ({ group, key, spec, action }) => {
    const onChange = vi.fn()
    render(
      <FieldFunction
        fieldName={key}
        fieldType={group.split("_")[0]}
        fieldSpec={spec}
        onChange={onChange}
      />,
    )
    const trigger = screen.queryByRole("button", { name: "Value options" })
    if (!trigger) return
    fireEvent.click(trigger)
    await screen.findByRole("button", { name: "Close" }, { timeout: 10000 })
    const exactStart = new RegExp(`^${action.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")}`)
    const modeItem =
      action === "JSON"
        ? screen.queryByRole("tab", { name: "JSON" })
        : screen.queryByRole("button", { name: exactStart })
    if (modeItem) {
      fireEvent.click(modeItem)
      if (action === "JSON") {
        const editor = await waitForJsonEditor()
        const draft = JSON.parse(editor.state.doc.toString())
        expect(validateSpecValue(draft, spec, key, group.split("_")[0])).toEqual([])
        expect(onChange).not.toHaveBeenCalled()
        return
      }
      expect(onChange.mock.calls.length, `${key}: ${action}`).toBe(1)
      expect(
        validateSpecValue(onChange.mock.calls[0][1], spec, key, group.split("_")[0]),
      ).toEqual([])
    }
  })

  it.each([
    ["fill-antialias", latest.paint_fill["fill-antialias"]],
    ["text-keep-upright", latest.layout_symbol["text-keep-upright"]],
    [
      "fill-extrusion-vertical-gradient",
      latest["paint_fill-extrusion"]["fill-extrusion-vertical-gradient"],
    ],
  ])("uses the true default for %s", (key, spec) => {
    const onChange = vi.fn()
    render(
      <FieldFunction
        fieldName={key as string}
        fieldType="paint"
        fieldSpec={spec}
        onChange={onChange}
      />,
    )
    const trueOption = screen.getByRole("radio", { name: "true" })
    const falseOption = screen.getByRole("radio", { name: "false" })
    expect((trueOption as HTMLInputElement).checked).toBe(true)
    expect((falseOption as HTMLInputElement).checked).toBe(false)
    fireEvent.click(falseOption)
    expect(onChange).toHaveBeenLastCalledWith(key, false)
  })

  it("upgrades legacy identity functions and keeps equivalent evaluation", async () => {
    const original = {
      type: "identity",
      property: "x",
      default: 19,
    }
    const onChange = vi.fn()
    function Fixture() {
      const [value, setValue] = useState<unknown>(original)
      return (
        <FieldFunction
          fieldName="circle-radius"
          fieldType="paint"
          fieldSpec={radius}
          value={value}
          onChange={(_, next) => {
            onChange(next)
            setValue(next)
          }}
        />
      )
    }
    render(<Fixture />)
    const summary = screen.getByRole("button", { name: /x/ })
    fireEvent.click(summary)
    await screen.findByRole("button", { name: "Close" }, { timeout: 10000 })
    const propertyCard = screen.getByRole("button", { pressed: true })
    expect(propertyCard.getAttribute("aria-label")).toBe("Property styling")
    fireEvent.click(screen.getByRole("tab", { name: "JSON" }))
    const expr = serializePropertyStyle(
      parsePropertyStyle(original, radius, "circle-radius"),
      radius,
    )
    expect(evaluate(expr)).toBe(
      styleFunction
        .createFunction(original, radius as unknown as Parameters<typeof styleFunction.createFunction>[1])
        .evaluate({ zoom: 0 }, { properties: {} }),
    )
  })

  it("keeps token substitution unchanged when viewing formatted text as JSON", async () => {
    const onChange = vi.fn()
    render(
      <FieldFunction
        fieldName="text-field"
        fieldType="layout"
        fieldSpec={latest.layout_symbol["text-field"]}
        value="Road {name}"
        onChange={onChange}
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: "Value options" }))
    await screen.findByRole("button", { name: "Close" }, { timeout: 10000 })
    fireEvent.click(screen.getByRole("tab", { name: "JSON" }))
    const editor = await waitForJsonEditor()
    expect(JSON.parse(editor.state.doc.toString())).toBe("Road {name}")
    expect(onChange).not.toHaveBeenCalled()
  })

  it("preserves let expressions across tabs, edits one reference, and restores the original", async () => {
    const original = ["let", "localized", ["coalesce", ["get", "name:mul"], ["get", "name"]], ["var", "localized"]]
    const changed = vi.fn()
    function Fixture() {
      const [value, setValue] = useState<unknown>(original)
      return <FieldFunction fieldName="text-field" fieldType="layout"
        fieldSpec={latest.layout_symbol["text-field"]} value={value}
        onChange={(_, next) => { setValue(next); changed(next) }} />
    }
    render(<Fixture />)
    fireEvent.click(screen.getByRole("button", { name: /Expression/ }))
    await screen.findByRole("button", { name: "Close" }, { timeout: 10000 })
    await waitForJsonEditor()
    const tab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }))
    tab("Visual")
    expect(screen.getByText("localized")).toBeTruthy()
    tab("JSON")
    expect(JSON.parse((await waitForJsonEditor()).state.doc.toString())).toEqual(original)
    tab("Visual")
    fireEvent.click(screen.getByRole("button", { name: "Zoom range styling" }))
    expect(screen.getByText("Replace expression")).toBeTruthy()
    fireEvent.click(screen.getByText("Cancel"))
    expect(changed).not.toHaveBeenCalled()
    const first = screen.getByLabelText("Referenced fields 1")
    fireEvent.change(first, { target: { value: "name:zh" } })
    fireEvent.blur(first)
    expect(changed).toHaveBeenLastCalledWith(["let", "localized",
      ["coalesce", ["get", "name:zh"], ["get", "name"]], ["var", "localized"]])
    tab("JSON")
    expect(JSON.parse((await waitForJsonEditor()).state.doc.toString())).toEqual(changed.mock.calls[0][0])
    fireEvent.click(screen.getByText("Restore original"))
    expect(changed).toHaveBeenLastCalledWith(original)
  })

  it("keeps incomplete JSON in place until the user fixes the draft", async () => {
    const onChange = vi.fn()
    render(<FieldFunction fieldName="circle-radius" fieldType="paint"
      fieldSpec={radius} value={4} onChange={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: "Value options" }))
    await screen.findByRole("button", { name: "Close" }, { timeout: 10000 })
    fireEvent.click(screen.getByRole("tab", { name: "JSON" }))
    const editor = await waitForJsonEditor()
    const replace = (insert: string) => act(() => {
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert } })
    })
    replace("[")
    const visual = screen.getByRole("tab", { name: "Visual" })
    await waitFor(() => expect(visual.getAttribute("aria-disabled")).toBe("true"))
    fireEvent.click(visual)
    expect(screen.getByRole("tabpanel", { name: "JSON" })).toBeTruthy()
    expect(editor.state.doc.toString()).toBe("[")
    expect(onChange).not.toHaveBeenCalled()
    replace("6")
    await waitFor(() => expect(visual.getAttribute("aria-disabled")).not.toBe("true"))
    expect(onChange).toHaveBeenCalledWith("circle-radius", 6)
    fireEvent.click(visual)
    expect(screen.getByRole("tabpanel", { name: "Visual" })).toBeTruthy()
  })

  it("does not unwrap imported token literals for text-field and icon-image", () => {
    const onChange = vi.fn()
    for (const fieldName of ["text-field", "icon-image"]) {
      const parsed = parsePropertyStyle(
        ["literal", "Road {name}"],
        (latest.layout_symbol as Record<string, StyleFieldSpec>)[fieldName],
        fieldName,
      )
      expect(parsed).toEqual({ mode: "expression", raw: ["literal", "Road {name}"] })
    }
    expect(onChange).not.toHaveBeenCalled()
  })

  it("accepts valid inline images through the complete field editor", async () => {
    render(
      <FieldFunction
        fieldName="text-field"
        fieldType="layout"
        fieldSpec={latest.layout_symbol["text-field"]}
        value={["format", ["image", "marker"], {}]}
        onChange={() => {}}
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: /Expression/ }))
    await screen.findByRole("button", { name: "Close" }, { timeout: 10000 })
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat()).toEqual([])
  })

  it("renders expression-valued defaults like heatmap-color without error", async () => {
    const onChange = vi.fn()
    render(
      <FieldFunction
        fieldName="heatmap-color"
        fieldType="paint"
        fieldSpec={latestScenario.paint_heatmap["heatmap-color"]}
        onChange={onChange}
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: "Value options" }))
    await screen.findByRole("button", { name: "Close" }, { timeout: 10000 })
    const view = await waitForJsonEditor()
    expect(view.state.doc.toString()).toContain("heatmap-density")
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat()).toEqual([])
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe("right styling popover interactions", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })

  it("switches between zoom stops without rewriting the nested rules", async () => {
    const onChange = vi.fn()
    const value = [
      "interpolate", ["exponential", 2], ["zoom"], 3, 0.5, 16,
      ["case", ["in", ["get", "class"], ["literal", ["river", "canal"]]], 10, 1],
    ]
    render(
      <FieldFunction fieldName="line-width" fieldType="paint"
        fieldSpec={latest.paint_line["line-width"]} value={value} onChange={onChange} />,
    )
    fireEvent.click(screen.getByRole("button", { name: "Value options" }))
    await screen.findByRole("button", { name: "Close" }, { timeout: 10000 })
    fireEvent.click(screen.getByRole("button", { name: "Z16" }))
    expect(screen.getByDisplayValue("river")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Z3" }))
    expect(screen.queryByDisplayValue("river")).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
  })

  it("supports switching line-width to zoom_property matrix, importing categories, and reverting to fixed", async () => {
    const onChange = vi.fn()
    const layerFields = [
      { name: "class", sampleValues: ["motorway", "primary"], inferredType: "string" as const },
    ]
    function Wrapper() {
      const [val, setVal] = useState<unknown>(2)
      return (
        <FieldFunction
          fieldName="line-width"
          fieldType="paint"
          fieldSpec={latest.paint_line["line-width"]}
          value={val}
          layerFields={layerFields}
          onChange={(_, next) => {
            onChange(next)
            setVal(next)
          }}
        />
      )
    }

    render(<Wrapper />)
    fireEvent.click(screen.getByRole("button", { name: "Value options" }))
    await screen.findByRole("button", { name: "Close" }, { timeout: 10000 })
    const fixed = screen.getByRole("button", { name: "Fixed value", pressed: true })
    expect(fixed.parentElement?.children).toHaveLength(4)
    fireEvent.click(screen.getByRole("button", { name: /Zoom & Property styling/ }))

    const latestExpr = onChange.mock.calls.at(-1)?.[0]
    expect(latestExpr[0]).toBe("interpolate")
    expect(latestExpr[2]).toEqual(["zoom"])
    expect(latestExpr[4][0]).toBe("match")
    expect(latestExpr[4][1]).toEqual(["get", "class"])

    fireEvent.click(screen.getByRole("button", { name: "Control points" }))
    fireEvent.click(screen.getByRole("button", { name: "Add category" }))
    const afterAdd = onChange.mock.calls.at(-1)?.[0]
    expect(afterAdd[4].length).toBeGreaterThan(latestExpr[4].length)

    fireEvent.click(screen.getByRole("button", { name: "Fixed value", pressed: false }))
    screen.getByRole("button", { name: "Fixed value", pressed: true })
    expect(typeof onChange.mock.calls.at(-1)?.[0]).toBe("number")
  })

  it("edits and disables property transition without rendering reset buttons", async () => {
    const onChange = vi.fn()
    const onTransitionChange = vi.fn()
    const { rerender } = render(
      <FieldFunction
        fieldName="line-color"
        fieldType="paint"
        fieldSpec={latest.paint_line["line-color"]}
        value="#ff0000"
        transitionSpec={latest.transition}
        onChange={onChange}
        onTransitionChange={onTransitionChange}
      />,
    )
    expect(screen.queryByRole("button", { name: "Reset property" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Value options" }))
    await screen.findByRole("button", { name: "Close" }, { timeout: 10000 })
    expect(screen.queryByRole("button", { name: "Reset property" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Enable transition" }))
    expect(onTransitionChange).toHaveBeenCalledWith({ duration: 300, delay: 0 })

    rerender(
      <FieldFunction
        fieldName="line-color"
        fieldType="paint"
        fieldSpec={latest.paint_line["line-color"]}
        value="#ff0000"
        transitionValue={{ duration: 300, delay: 0 }}
        transitionSpec={latest.transition}
        onChange={onChange}
        onTransitionChange={onTransitionChange}
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: "Disable transition" }))
    expect(onTransitionChange).toHaveBeenLastCalledWith(undefined)
  })

  it("routes special array expressions and functions to their proper editor", () => {
    for (const type of ["padding", "numberArray", "colorArray", "variableAnchorOffsetCollection"]) {
      expect(getDataType(["get", "value"], { type })).toBe("expression")
      expect(
        getDataType(
          { stops: [[0, 0], [10, 1]] },
          { type },
        ),
      ).toBe("zoom_function")
    }
    expect(getDataType(null)).toBe("value")
    expect(expandPadding([2, 3])).toEqual([2, 3, 2, 3])
    expect(expandPadding([2, 3, 4])).toEqual([2, 3, 4, 3])
    expect(expandPadding(0)).toEqual([0, 0, 0, 0])
  })

  it("hides advanced styling button for constant or global-state-only properties", () => {
    for (const [key, spec] of [
      ["visibility", latest.layout_background.visibility],
      ["visibility", latest.layout_fill.visibility],
      [
        "fill-extrusion-rounded-corner-distance",
        latest["layout_fill-extrusion"]["fill-extrusion-rounded-corner-distance"],
      ],
    ] as const) {
      render(
        <FieldFunction
          fieldName={key}
          fieldType="layout"
          fieldSpec={spec}
          onChange={() => {}}
        />,
      )
      expect(screen.queryByRole("button", { name: "Value options" })).toBeNull()
      cleanup()
    }
  })

  it("opens expression-only dynamic values directly in JSON without an empty visual tab", async () => {
    render(
      <FieldFunction
        fieldName="visibility"
        fieldType="layout"
        fieldSpec={latest.layout_background.visibility}
        value={["case", ["global-state", "hidden"], "none", "visible"]}
        onChange={() => {}}
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: "Value options" }))
    await screen.findByRole("button", { name: "Close" }, { timeout: 10000 })
    expect(screen.queryByRole("tab", { name: "Visual" })).toBeNull()
    const view = await waitForJsonEditor()
    expect(view.state.doc.toString()).toContain("global-state")
  })

  it("renders aligned multi-row dasharray inputs and add/remove controls when dashed", () => {
    const onChange = vi.fn()
    const spec = latest.paint_line["line-dasharray"]
    const { rerender } = render(
      <FieldFunction
        fieldName="line-dasharray"
        fieldType="paint"
        fieldSpec={spec}
        value={undefined}
        onChange={onChange}
      />,
    )
    expect(screen.queryByText("Dash length")).toBeNull()
    expect(screen.queryByText("Gap length")).toBeNull()

    fireEvent.click(screen.getByRole("radio", { name: "Dashed line" }))
    expect(onChange).toHaveBeenLastCalledWith("line-dasharray", [4, 2])

    rerender(
      <FieldFunction
        fieldName="line-dasharray"
        fieldType="paint"
        fieldSpec={spec}
        value={[4, 2]}
        onChange={onChange}
      />,
    )
    expect(screen.getByText("Dash length")).toBeTruthy()
    expect(screen.getByText("Gap length")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Add" }))
    expect(onChange).toHaveBeenLastCalledWith("line-dasharray", [4, 2, 2])

    rerender(
      <FieldFunction
        fieldName="line-dasharray"
        fieldType="paint"
        fieldSpec={spec}
        value={[4, 2, 2]}
        onChange={onChange}
      />,
    )
    expect(screen.getByText("Dash length 2")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Remove array item" }))
    expect(onChange).toHaveBeenLastCalledWith("line-dasharray", [4, 2])

    fireEvent.click(screen.getByRole("radio", { name: "Solid line" }))
    expect(onChange).toHaveBeenLastCalledWith("line-dasharray", undefined)
  })
})
