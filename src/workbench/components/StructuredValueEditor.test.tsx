// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { createPropertyExpression } from "@maplibre/maplibre-gl-style-spec"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
import { afterEach, describe, expect, it, vi } from "vitest"
import { validateSpecValue, maplibreStyleSpec as latest } from "../../index"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { ProjectionEditor, StructuredExpressionEditor } from "./StructuredValueEditor"

const { t } = vi.hoisted(() => ({
  t: (key: string, params?: Record<string, unknown>) =>
    params ? key.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params[k] ?? "")) : key,
}))

vi.mock("../i18n", () => ({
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
  const radius = latest.paint_circle["circle-radius"]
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
  async function changeJson(value: unknown, index = 0) {
    const view = await waitForJsonEditor(index)
    act(() =>
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: JSON.stringify(value),
        },
      }),
    )
  }
  function evaluate(value: unknown, spec: unknown = radius, properties: Record<string, unknown> = {}) {
    const result = createPropertyExpression(
      value,
      "test",
      spec as Parameters<typeof createPropertyExpression>[2],
    )
    expect(result.result).toBe("success")
    return result.result === "success"
      ? result.value.evaluate(
          {
            zoom: 0,
          },
          {
            type: "Point",
            properties,
          } as unknown as Parameters<typeof result.value.evaluate>[1],
        )
      : undefined
  }
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("edits format sections and fallback images without losing unknown options", () => {
    const onChange = vi.fn()
    render(
      <StructuredExpressionEditor
        spec={latest.layout_symbol["text-field"]}
        value={[
          "format",
          "Hello",
          {
            "font-scale": 2,
            "text-font": ["literal", ["Noto Sans"]],
          },
        ]}
        onChange={onChange}
      />,
    )
    fireEvent.click(
      screen.getByRole("button", {
        name: "Add text section",
      }),
    )
    expect(onChange.mock.calls[0][0]).toEqual([
      "format",
      "Hello",
      {
        "font-scale": 2,
        "text-font": ["literal", ["Noto Sans"]],
      },
      "",
      {},
    ])
    expect(
      validateSpecValue(
        onChange.mock.calls[0][0],
        latest.layout_symbol["text-field"],
        "text-field",
      ),
    ).toEqual([])
    cleanup()
    render(
      <StructuredExpressionEditor
        spec={latest.layout_symbol["icon-image"]}
        value={["image", "primary"]}
        onChange={onChange}
      />,
    )
    fireEvent.click(
      screen.getByRole("button", {
        name: "Add fallback image",
      }),
    )
    const lastCall = onChange.mock.calls.at(-1)
    if (!lastCall) throw new Error("Expected onChange call")
    expect(
      validateSpecValue(
        lastCall[0],
        latest.layout_symbol["icon-image"],
        "icon-image",
      ),
    ).toEqual([])
  })
  it("preserves all format sections with omitted or mixed options", () => {
    const spec = latest.layout_symbol["text-field"]
    const onChange = vi.fn()
    const original = [
      "format",
      "A",
      "B",
      {
        "font-scale": 3,
      },
      "C",
    ]
    render(<StructuredExpressionEditor spec={spec} value={original} onChange={onChange} />)
    expect(
      screen.getAllByRole("textbox", {
        name: "Section text",
      }),
    ).toHaveLength(3)
    fireEvent.change(
      screen.getAllByRole("textbox", {
        name: "Font scale",
      })[0],
      {
        target: {
          value: "2",
        },
      },
    )
    const lastCall = onChange.mock.calls.at(-1)
    if (!lastCall) throw new Error("Expected onChange call")
    const next = lastCall[0]
    expect(next).toEqual([
      "format",
      "A",
      {
        "font-scale": 2,
      },
      "B",
      {
        "font-scale": 3,
      },
      "C",
    ])
    expect(validateSpecValue(next, spec, "text-field", "layout")).toEqual([])
    expect(String(evaluate(next, spec))).toBe("ABC")
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Remove section",
      })[0],
    )
    expect(onChange).toHaveBeenLastCalledWith([
      "format",
      "B",
      {
        "font-scale": 3,
      },
      "C",
    ])
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Remove section",
      })[1],
    )
    expect(onChange).toHaveBeenLastCalledWith(["format", "A", "C"])
  })
  it("validates inline images in their format context and rejects invalid section edits", async () => {
    const spec = latest.layout_symbol["text-field"]
    const onChange = vi.fn()
    const value = ["format", ["image", "marker"], {}]
    render(<StructuredExpressionEditor spec={spec} value={value} onChange={onChange} />)
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat()).toEqual([])
    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Icon name",
      }),
      {
        target: {
          value: "other",
        },
      },
    )
    fireEvent.blur(
      screen.getByRole("textbox", {
        name: "Icon name",
      }),
    )
    expect(onChange).toHaveBeenLastCalledWith(["format", ["image", "other"], {}])
    onChange.mockClear()
    fireEvent.click(screen.getByRole("button", { name: "Section fonts and options" }))
    await changeJson({
      "font-scale": "invalid",
    })
    expect(onChange).not.toHaveBeenCalled()
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat().length).toBeGreaterThan(0)
  })
  it.each(
    ["globe", "mercator", "vertical-perspective", ["globe", "mercator", 0.7]].map((value) => [
      value,
    ]),
  )("preserves projection when reselecting its mode: %j", (value) => {
    const onChange = vi.fn()
    render(<ProjectionEditor value={value} onChange={onChange} />)
    chooseOption(
      "Projection mode",
      Array.isArray(value) ? "Blend projections" : "Single projection",
    )
    expect(onChange).not.toHaveBeenCalled()
    chooseOption(
      "Projection mode",
      Array.isArray(value) ? "Single projection" : "Blend projections",
    )
    expect(onChange).toHaveBeenLastCalledWith(Array.isArray(value) ? "globe" : [value, "globe", 0])
  })
  it("collapses complex format sections and preserves sibling sections when editing", async () => {
    const onChange = vi.fn()
    const value = ["format", ["case", ["has", "name"], "Named", "Unnamed"], {}, " suffix", {}]
    render(
      <StructuredExpressionEditor
        spec={latest.layout_symbol["text-field"]}
        value={value}
        onChange={onChange}
      />,
    )
    expect(
      screen.queryByRole("button", {
        name: "Add rule",
      }),
    ).toBeNull()
    expect(
      (
        screen.getByRole("textbox", {
          name: "Section text",
        }) as HTMLInputElement
      ).value,
    ).toBe(" suffix")
    fireEvent.click(screen.getByRole("button", { name: "Text section 1 · 1 conditional rules" }))
    const output = await screen.findByRole("textbox", {
      name: "Output value 1",
    })
    fireEvent.change(output, {
      target: {
        value: "Updated",
      },
    })
    fireEvent.blur(output)
    expect(onChange).toHaveBeenLastCalledWith([
      "format",
      ["case", ["has", "name"], "Updated", "Unnamed"],
      {},
      " suffix",
      {},
    ])
  })
})
