// @vitest-environment jsdom
import { v8 } from "@maplibre/maplibre-gl-style-spec"
import { cleanup, fireEvent, render, within } from "@testing-library/react"
import type { TFunction } from "i18next"
import type { LayerSpecification } from "maplibre-gl"
import type { ComponentProps } from "react"
import { afterEach, expect, test, vi } from "vitest"
import type { StyleSpecRoot } from "../../style-spec-types"
import LayerEditor, { getLayerPropertyGroups } from "./LayerEditor"

afterEach(cleanup)

const LAYER: LayerSpecification = {
  id: "Main roads",
  type: "line",
  source: "street-data",
  paint: {
    "line-color": "#004455",
    "line-width": 7,
    "line-opacity": 0.625,
  },
}
const REQUIRED_PROPS = {
  sources: {},
  spec: v8,
  layerIndex: 0,
  onLayerChanged: vi.fn(),
  onLayerIdChange: vi.fn(),
  onMoveLayer: vi.fn(),
  onLayerDestroy: vi.fn(),
  onLayerCopy: vi.fn(),
  onLayerVisibilityToggle: vi.fn(),
} satisfies Omit<ComponentProps<typeof LayerEditor>, "layer">

test("groups every style-spec property once and puts the common controls first", () => {
  const translate = ((key: string) => key) as unknown as TFunction
  const specRoot = v8 as StyleSpecRoot
  for (const type of Object.keys(v8.layer.type.values)) {
    const groups = getLayerPropertyGroups(type as LayerSpecification["type"], translate)
    const fields = groups.flatMap((group) => group.fields)
    const expected = [
      ...Object.keys((specRoot[`paint_${type}`] as Record<string, unknown> | undefined) ?? {}),
      ...Object.keys((specRoot[`layout_${type}`] as Record<string, unknown> | undefined) ?? {}),
    ]
    expect([...fields].sort()).toEqual(expected.sort())
    expect(groups[0].id).toBe("common")
  }
  expect(getLayerPropertyGroups("line", translate)[0].fields).toEqual([
    "line-color",
    "line-width",
    "line-opacity",
    "line-dasharray",
  ])
  expect(getLayerPropertyGroups("fill", translate)[0].fields).toEqual([
    "fill-color",
    "fill-opacity",
    "fill-outline-color",
  ])
})

test.each(["icon", "text"] as const)("keeps %s controls up front without losing the other symbol fields", (mode) => {
  const translate = ((key: string) => key) as unknown as TFunction
  const groups = getLayerPropertyGroups("symbol", translate, mode)
  expect(groups[0].fields).toEqual(
    mode === "icon"
      ? ["icon-image", "icon-color", "icon-size", "icon-opacity"]
      : ["text-field", "text-color", "text-size", "text-opacity"],
  )
  const all = groups.flatMap((group) => group.fields)
  expect(all.sort()).toEqual([...Object.keys(v8.layout_symbol), ...Object.keys(v8.paint_symbol)].sort())
})

test("offers range shortcuts and numeric edits without color recommendations", () => {
  const onLayerChanged = vi.fn()
  const view = render(
    <LayerEditor
      {...REQUIRED_PROPS}
      layer={LAYER}
      onLayerChanged={onLayerChanged}
    />,
  )
  const common = within(view.getByRole("region", { name: "Common styles" }))
  expect(view.getByRole("heading", { name: "Main roads" })).toBeTruthy()
  expect(view.getAllByRole("heading", { level: 3 })[0].textContent).toBe("Common styles")
  expect(common.getByRole("textbox", { name: "Line opacity" })).toHaveProperty("value", "0.625")
  expect(common.getByRole("slider", { name: "Adjust Line opacity" })).toBeTruthy()
  expect(common.getByRole("slider", { name: "Adjust Line width" })).toBeTruthy()
  expect(common.getByRole("radio", { name: "Solid line", checked: true })).toBeTruthy()
  expect(common.queryByRole("button", { name: /^Use color/ })).toBeNull()
  expect(onLayerChanged).not.toHaveBeenCalled()

  fireEvent.change(common.getByRole("textbox", { name: "Line width" }), { target: { value: "32.125" } })
  expect(onLayerChanged).toHaveBeenLastCalledWith(0, {
    ...LAYER,
    paint: { ...LAYER.paint, "line-width": 32.125 },
  })
})

test("opens hidden search results and finds transition-only properties with errors", () => {
  const layer: LayerSpecification = {
    id: "Quiet streets",
    type: "line",
    source: "street-data",
    paint: {
      "line-color": "red",
      "line-blur-transition": { duration: 400, delay: -1 },
    },
  }
  const view = render(
    <LayerEditor
      {...REQUIRED_PROPS}
      layer={layer}
      errors={[{
        message: "Invalid transition delay",
        parsed: {
          type: "layer",
          data: { index: 0, key: "paint.line-blur-transition.delay", message: "Invalid transition delay" },
        },
      }]}
    />,
  )
  const effects = view.getByRole("button", { name: /Effects.*1 style errors/ })
  expect(effects.getAttribute("aria-expanded")).toBe("false")
  expect(view.getByRole("button", { name: /Cap and join/ }).getAttribute("aria-expanded")).toBe("false")
  expect(view.queryByRole("button", { name: /Visibility zoom/ })).toBeNull()
  expect(view.getByRole("textbox", { name: "Min Zoom" })).toBeTruthy()
  expect(view.getByRole("textbox", { name: "Max Zoom" })).toBeTruthy()

  const configured = view.getByRole("button", { name: "Configured 2" })
  fireEvent.click(configured)
  expect(view.queryByRole("button", { name: /Cap and join/ })).toBeNull()
  expect(view.getByRole("button", { name: /Effects/ }).getAttribute("aria-expanded")).toBe("true")
  expect(view.getByRole("alert").textContent).toBe("Invalid transition delay")
  fireEvent.click(configured)

  const search = view.getByRole("textbox", { name: "Search properties" })
  fireEvent.change(search, { target: { value: "line-gradient" } })
  expect(view.getByRole("button", { name: /Pattern and gradient/ }).getAttribute("aria-expanded")).toBe("true")
  fireEvent.change(search, { target: { value: "line-blur-transition" } })
  expect(view.getByRole("alert").textContent).toBe("Invalid transition delay")
})

test("resets style search, configured filter, and scroll when another layer is selected", () => {
  const { rerender, ...view } = render(<LayerEditor {...REQUIRED_PROPS} layer={LAYER} />)
  fireEvent.click(view.getByRole("button", { name: "Configured 3" }))
  fireEvent.change(view.getByRole("textbox", { name: "Search properties" }), { target: { value: "line-cap" } })
  const scroll = view.container.querySelector<HTMLElement>('[data-slot="layer-style-editor-scroll"]')
  expect(scroll).toBeTruthy()
  if (scroll) scroll.scrollTop = 120

  rerender(<LayerEditor {...REQUIRED_PROPS} layer={{ id: "Land", type: "fill", source: "street-data" }} />)
  expect(view.getByRole("heading", { name: "Land" })).toBeTruthy()
  expect(view.getByRole("textbox", { name: "Search properties" })).toHaveProperty("value", "")
  expect(view.getByRole("button", { name: "Configured 0", pressed: false })).toBeTruthy()
  expect(scroll?.scrollTop).toBe(0)
  expect(view.getByRole("textbox", { name: "Fill opacity" })).toBeTruthy()
})

test("keeps dynamic properties in their expression editor and honors the layer visibility override", () => {
  const onLayerChanged = vi.fn()
  const onLayerVisibilityToggle = vi.fn()
  const view = render(
    <LayerEditor
      {...REQUIRED_PROPS}
      layer={{
        id: "Classified",
        type: "line",
        source: "street-data",
        layout: { visibility: ["case", false, ["get", "visibility"], "none"] },
        paint: {
          "line-color": ["get", "color"],
          "line-opacity": ["get", "opacity"],
        },
      }}
      onLayerChanged={onLayerChanged}
      onLayerVisibilityToggle={onLayerVisibilityToggle}
    />,
  )
  const common = within(view.getByRole("region", { name: "Common styles" }))
  expect(common.queryByRole("slider", { name: "Adjust Line opacity" })).toBeNull()
  expect(common.queryByRole("textbox", { name: "Line opacity" })).toBeNull()
  expect(view.getByRole("status").textContent).toContain("Layer hidden")
  fireEvent.click(view.getByRole("button", { name: "Show layer" }))
  expect(onLayerVisibilityToggle).toHaveBeenCalledWith(0)
  fireEvent.click(view.getByRole("button", { name: "Show" }))
  expect(onLayerVisibilityToggle).toHaveBeenCalledTimes(2)
  expect(onLayerChanged).not.toHaveBeenCalled()
})

function sliderTrack(slider: HTMLElement) {
  const track = slider.closest('[data-slot="slider"]')?.querySelector<HTMLElement>('[data-slot="slider-track"]')
  if (!track?.parentElement) throw new Error("Slider track is missing")
  Object.defineProperty(track.parentElement, "hasPointerCapture", { value: () => false })
  vi.spyOn(track.parentElement, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 100, 10))
  track.parentElement.querySelectorAll('[data-slot="slider-thumb"]').forEach((thumb, index) => {
    vi.spyOn(thumb, "getBoundingClientRect").mockReturnValue(new DOMRect(index * 100 - 5, 0, 10, 10))
  })
  return track
}

test("previews a continuous edit and commits only its final value", () => {
  const onLayerChanged = vi.fn()
  const onLayerPreview = vi.fn()
  const view = render(
    <LayerEditor {...REQUIRED_PROPS} layer={LAYER} onLayerChanged={onLayerChanged} onLayerPreview={onLayerPreview} />,
  )
  const opacity = view.getByRole("slider", { name: "Adjust Line opacity" })
  const track = sliderTrack(opacity)
  fireEvent.pointerDown(track, { button: 0, clientX: 20, clientY: 5 })
  fireEvent.pointerMove(track, { buttons: 1, clientX: 50, clientY: 5 })
  expect(onLayerChanged).not.toHaveBeenCalled()
  expect(onLayerPreview).toHaveBeenLastCalledWith(0, expect.objectContaining({
    paint: expect.objectContaining({ "line-opacity": 0.5 }),
  }))
  fireEvent.pointerUp(track, { button: 0, clientX: 50, clientY: 5 })
  expect(onLayerChanged).toHaveBeenCalledTimes(1)
  expect(onLayerChanged.mock.calls[0][1].paint["line-opacity"]).toBe(0.5)
  expect(onLayerPreview).toHaveBeenLastCalledWith(0, undefined)

  fireEvent.pointerDown(track, { button: 0, clientX: 30, clientY: 5 })
  fireEvent.pointerCancel(track, { clientX: 30, clientY: 5 })
  expect(onLayerChanged).toHaveBeenCalledTimes(1)
  expect(onLayerPreview).toHaveBeenLastCalledWith(0, undefined)
  fireEvent.keyDown(opacity, { key: "ArrowRight" })
  fireEvent.keyUp(opacity, { key: "ArrowRight" })
  expect(onLayerChanged).toHaveBeenCalledTimes(2)

  fireEvent.pointerDown(track, { button: 0, clientX: 70, clientY: 5 })
  view.unmount()
  expect(onLayerPreview).toHaveBeenLastCalledWith(0, undefined)
  expect(onLayerChanged).toHaveBeenCalledTimes(2)
})

test("editing the background color replaces a conflicting pattern in one layer update", () => {
  const layer: LayerSpecification = {
    id: "Background",
    type: "background",
    paint: { "background-color": "#abcdef", "background-pattern": "dots", "background-opacity": 0.8 },
  }
  const onLayerChanged = vi.fn()
  const view = render(<LayerEditor {...REQUIRED_PROPS} layer={layer} onLayerChanged={onLayerChanged} />)
  fireEvent.change(view.getByDisplayValue("#abcdef"), { target: { value: "#17E658" } })
  expect(onLayerChanged).toHaveBeenCalledExactlyOnceWith(0, {
    ...layer,
    paint: { "background-color": "#17E658", "background-opacity": 0.8 },
  })
  expect(layer.paint?.["background-pattern"]).toBe("dots")
})

test("edits zoom limits through one range and two numeric inputs", () => {
  const onLayerChanged = vi.fn()
  const onLayerPreview = vi.fn()
  const view = render(
    <LayerEditor {...REQUIRED_PROPS} layer={LAYER} onLayerChanged={onLayerChanged} onLayerPreview={onLayerPreview} />,
  )
  const thumbs = view.getAllByRole("slider", { name: "Visibility zoom" })
  expect(thumbs).toHaveLength(2)
  const track = sliderTrack(thumbs[0])
  fireEvent.pointerDown(track, { button: 0, clientX: 10, clientY: 5 })
  fireEvent.pointerMove(track, { buttons: 1, clientX: 50, clientY: 5 })
  expect(view.getByLabelText("Min Zoom")).toHaveProperty("value", "12")
  expect(onLayerPreview).toHaveBeenLastCalledWith(0, { ...LAYER, minzoom: 12 })
  expect(onLayerChanged).not.toHaveBeenCalled()
  fireEvent.pointerUp(track, { button: 0, clientX: 50, clientY: 5 })
  expect(onLayerChanged).toHaveBeenCalledExactlyOnceWith(0, { ...LAYER, minzoom: 12 })
  fireEvent.change(view.getByLabelText("Max Zoom"), { target: { value: "18.5" } })
  expect(onLayerChanged).toHaveBeenLastCalledWith(0, { ...LAYER, maxzoom: 18.5 })
})

test("keeps partial names local until committing a layer rename", () => {
  const rename = vi.fn()
  const view = render(<LayerEditor {...REQUIRED_PROPS} layer={LAYER} onLayerIdChange={rename} />)
  const input = view.container.querySelector('[data-wd-key="layer-editor.layer-id.input"]')
  if (!input) throw new Error("Missing layer ID input")
  fireEvent.change(input, { target: { value: "b" } })
  fireEvent.change(input, { target: { value: "bc" } })
  expect(rename).not.toHaveBeenCalled()
  fireEvent.blur(input)
  expect(rename).toHaveBeenCalledExactlyOnceWith(0, LAYER.id, "bc")
})
