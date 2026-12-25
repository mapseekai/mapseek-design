// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { maplibreStyleSpec as latest } from "../../index"
import PropertyGroup from "./PropertyGroup"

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
  it("offers explicit fixes for conflicting requirements without mutating on mount", () => {
    const onChange = vi.fn()
    render(
      <PropertyGroup
        layer={{
          id: "b",
          type: "background",
          paint: {
            "background-color": "#ffffff",
            "background-pattern": "pattern",
          },
        }}
        groupFields={["background-color"]}
        spec={latest}
        onChange={onChange}
      />,
    )
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove conflicting {{property}}",
      }),
    )
    expect(onChange).toHaveBeenCalledWith("paint", "background-pattern", undefined)
  })
  it("offers text fields from only the selected source and writes a label token", async () => {
    useEditorUiStore.setState({
      sources: {
        selected: {
          type: "vector",
          layers: ["places"],
          fields: {
            places: ["name"],
          },
        },
        other: {
          type: "vector",
          layers: ["places"],
          fields: {
            places: ["unrelated"],
          },
        },
      },
      vectorLayers: {
        [JSON.stringify(["selected", "places"])]: {
          population: {},
        },
        [JSON.stringify(["other", "places"])]: {
          unrelated: {},
        },
      },
    })
    const onChange = vi.fn()
    render(
      <PropertyGroup
        layer={{
          id: "labels",
          type: "symbol",
          source: "selected",
          "source-layer": "places",
        }}
        groupFields={["text-field"]}
        spec={latest}
        onChange={onChange}
      />,
    )
    const input = screen.getByRole("combobox")
    fireEvent.focus(input)
    fireEvent.keyDown(input, {
      key: "ArrowDown",
    })
    expect(
      await screen.findByRole("option", {
        name: "{name}",
      }),
    ).toBeTruthy()
    expect(
      screen.getByRole("option", {
        name: "{population}",
      }),
    ).toBeTruthy()
    expect(
      screen.queryByRole("option", {
        name: "{unrelated}",
      }),
    ).toBeNull()
    fireEvent.click(
      screen.getByRole("option", {
        name: "{name}",
      }),
    )
    expect(onChange).toHaveBeenCalledWith("layout", "text-field", "{name}")
  })
})

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { test } from "vitest"
test("unused dependent fields do not prompt to configure a missing icon", async () => {
  const { default: PropertyGroup } = await import("./PropertyGroup")
  const { v8 } = await import("@maplibre/maplibre-gl-style-spec")
  const props = { groupFields: ["icon-color"], spec: v8, errors: {}, onChange: () => {} }
  const empty = renderToStaticMarkup(
    createElement(PropertyGroup, {
      ...props,
      layer: { id: "test", type: "symbol", source: "test" },
    }),
  )
  expect(empty).not.toContain("Set required")
  const configured = renderToStaticMarkup(
    createElement(PropertyGroup, {
      ...props,
      layer: { id: "test", type: "symbol", source: "test", paint: { "icon-color": "red" } },
    }),
  )
  expect(configured).toContain("Set required")
})
test("mixed symbol controls identify text and icons without losing fields", async () => {
  const { render, cleanup, within } = await import("@testing-library/react")
  const { default: PropertyGroup } = await import("./PropertyGroup")
  const { v8 } = await import("@maplibre/maplibre-gl-style-spec")
  const view = render(
    createElement(PropertyGroup, {
      layer: {
        id: "test",
        type: "symbol",
        source: "test",
        layout: { "text-rotate": 15, "icon-rotate": 30 },
      },
      groupFields: ["text-anchor", "icon-anchor", "text-rotate", "icon-rotate"],
      spec: v8,
      errors: {},
      onChange: () => {},
    }),
  )
  try {
    const text = view.getByRole("region", { name: "Text" })
    const icon = view.getByRole("region", { name: "Icon" })
    expect(within(text).getByRole("heading", { name: "Text" })).toBeTruthy()
    expect(within(icon).getByRole("heading", { name: "Icon" })).toBeTruthy()
    expect(within(text).getByRole("textbox", { name: "text-rotate" })).toHaveProperty("value", "15")
    expect(within(icon).getByRole("textbox", { name: "icon-rotate" })).toHaveProperty("value", "30")
  } finally {
    cleanup()
  }
})
