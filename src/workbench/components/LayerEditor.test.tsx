// @vitest-environment jsdom
import { createElement } from "react"
import { expect, test } from "vitest"

test("groups style properties progressively without losing advanced fields", async () => {
  const { getLayoutForType } = await import("./LayerEditor")
  const { v8 } = await import("@maplibre/maplibre-gl-style-spec")
  const translate = ((key: string) => key) as any
  for (const type of Object.keys(v8.layer.type.values)) {
    const groups = getLayoutForType(type as any, translate)
    const fields = groups.flatMap((group) => group.fields)
    const expected = [
      ...Object.keys((v8 as any)[`paint_${type}`] ?? {}),
      ...Object.keys((v8 as any)[`layout_${type}`] ?? {}),
    ]
    expect([...fields].sort()).toEqual(expected.sort())
    expect(new Set(fields).size).toBe(fields.length)
  }
  expect(getLayoutForType("line", translate).map((group) => group.id)).toEqual([
    "appearance",
    "stroke-detail",
    "layout",
    "effects",
  ])
  expect(getLayoutForType("fill", translate)[0].fields).toEqual([
    "fill-color",
    "fill-outline-color",
    "fill-opacity",
    "fill-pattern",
  ])
  expect(getLayoutForType("symbol", translate).map((group) => group.id)).toEqual([
    "text",
    "icon",
    "position",
    "placement",
    "advanced",
  ])
}, 30_000)

test("keeps unused line sections collapsed, counts property transitions, and searches across groups", async () => {
  const { render, fireEvent, cleanup } = await import("@testing-library/react")
  const { default: LayerEditor } = await import("./LayerEditor")
  const { v8 } = await import("@maplibre/maplibre-gl-style-spec")
  const noop = () => {}
  const view = render(
    createElement(LayerEditor, {
      layer: {
        id: "test",
        type: "line",
        source: "test",
        paint: {
          "line-color": "red",
          "line-blur-transition": { duration: 400, delay: 50 },
        },
      },
      sources: {},
      vectorLayers: {},
      spec: v8,
      layerIndex: 0,
      onLayerChanged: noop,
      onLayerIdChange: noop,
      onMoveLayer: noop,
      onLayerDestroy: noop,
      onLayerCopy: noop,
      onLayerVisibilityToggle: noop,
    }),
  )
  try {
    expect(view.queryByRole("button", { name: "Transitions" })).toBeNull()
    expect(
      view.getByRole("button", { name: "Cap and join" }).getAttribute("aria-expanded"),
    ).toBe("false")
    expect(
      view.getByRole("button", { name: "Layout and offset" }).getAttribute("aria-expanded"),
    ).toBe("false")
    expect(
      view.getByRole("button", { name: /Effects/ }).getAttribute("aria-expanded"),
    ).toBe("true")
    expect(view.getByRole("button", { name: /Configured/ }).textContent).toContain("2")

    fireEvent.click(view.getByRole("button", { name: /Configured/ }))
    expect(view.queryByRole("button", { name: "Cap and join" })).toBeNull()
    expect(view.getByRole("button", { name: /Basic appearance/ })).toBeTruthy()
    expect(view.getByRole("button", { name: /Effects/ })).toBeTruthy()
    fireEvent.click(view.getByRole("button", { name: /Configured/ }))

    const search = view.getByRole("textbox", { name: "Search properties" })
    fireEvent.change(search, { target: { value: "line-cap" } })
    const capAndJoin = view.getByRole("button", { name: "Cap and join" })
    expect(capAndJoin.getAttribute("aria-expanded")).toBe("true")
    fireEvent.change(search, { target: { value: "line-offset" } })
    expect(
      view.getByRole("button", { name: "Layout and offset" }).getAttribute("aria-expanded"),
    ).toBe("true")
  } finally {
    cleanup()
  }
})
