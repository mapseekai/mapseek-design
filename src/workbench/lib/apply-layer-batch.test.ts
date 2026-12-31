import type { BackgroundLayerSpecification, Map as MapLibreMap, StyleSpecification } from "maplibre-gl"
import { expect, it, vi } from "vitest"
import { applyPaintEdit } from "./apply-paint-edit"
import { LABEL_DEDUP_KEY } from "./label-deduplication"

function fixture() {
  const style = {
    version: 8 as const, sources: {},
    layers: Array.from({ length: 64 }, (_, i): BackgroundLayerSpecification => ({
      id: "layer-" + i, type: "background", paint: { "background-color": "blue" },
    })),
  }
  const order = style.layers.map(l => l.id)
  const moveLayer = vi.fn((id: string, before?: string) => {
    order.splice(order.indexOf(id), 1)
    order.splice(before ? order.indexOf(before) : order.length, 0, id)
  })
  const setPaintProperty = vi.fn()
  const setLayoutProperty = vi.fn()
  const map = { getLayersOrder: () => order.slice(), setPaintProperty, setLayoutProperty, moveLayer } as unknown as MapLibreMap
  const apply = (next: StyleSpecification) => applyPaintEdit(map, style, next)
  return { style, apply, order, moveLayer, setPaintProperty, setLayoutProperty }
}

it("updates group visibility and scalar paint values without rebuilding the style", () => {
  const { style, apply, setPaintProperty, setLayoutProperty } = fixture()
  const layers = style.layers.map(l => ({ ...l, layout: { visibility: "none" as const }, paint: { "background-color": "red" } }))
  expect(apply({ ...style, layers })).toBe(true)
  expect(setPaintProperty).toHaveBeenCalledTimes(64)
  expect(setLayoutProperty).toHaveBeenCalledTimes(64)
  expect(setPaintProperty).toHaveBeenLastCalledWith("layer-63", "background-color", "red")
  expect(setLayoutProperty).toHaveBeenLastCalledWith("layer-63", "visibility", "none")
})

it("keeps the maximum number of existing layers in order", () => {
  for (const shift of [1, 2, 17, 32, 60, 63]) {
    const { style, order, moveLayer, apply } = fixture()
    const layers = [...style.layers.slice(shift), ...style.layers.slice(0, shift)]
    expect(apply({ ...style, layers })).toBe(true)
    expect(order).toEqual(layers.map(l => l.id))
    expect(moveLayer).toHaveBeenCalledTimes(Math.min(shift, 64 - shift))
  }
  const { style, order, apply } = fixture()
  const layers = style.layers.slice().reverse()
  expect(apply({ ...style, layers })).toBe(true)
  expect(order).toEqual(layers.map(l => l.id))
})

it("preflights all changes before touching the runtime", () => {
  const { style, apply, moveLayer, order, setPaintProperty, setLayoutProperty } = fixture()
  const layers = style.layers.map(l => ({ ...l, paint: { "background-color": "red" } }))
  expect(apply({ ...style, layers, center: [1, 2] })).toBe(false)
  expect(apply({ ...style, layers: [...layers.slice(0, -1), { type: "background", id: "layer-63" }] })).toBe(false)
  expect(apply({ ...style, layers: layers.slice().reverse() })).toBe(false)
  style.layers[0].metadata = { [LABEL_DEDUP_KEY]: { enabled: true } }
  expect(apply({ ...style, layers: style.layers.slice().reverse() })).toBe(false)
  delete style.layers[0].metadata
  order.push("host-overlay")
  expect(apply({ ...style, layers })).toBe(false)
  expect(moveLayer).not.toHaveBeenCalled()
  expect(setPaintProperty).not.toHaveBeenCalled()
  expect(setLayoutProperty).not.toHaveBeenCalled()
})

it("keeps one-property edits on the single-layer path even on a large map", () => {
  const { style, setPaintProperty } = fixture()
  const map = { getLayer: () => ({}), setPaintProperty } as unknown as MapLibreMap
  const layers = style.layers.slice()
  layers[55] = { ...layers[55], paint: { "background-color": "red" } }
  expect(applyPaintEdit(map, style, { ...style, layers })).toBe(true)
  expect(setPaintProperty).toHaveBeenCalledExactlyOnceWith("layer-55", "background-color", "red")
})

it("falls back for expressions, property removals and different runtime order", () => {
  const { style, apply, order, setPaintProperty } = fixture()
  const layers = style.layers.map(l => ({ ...l, paint: { "background-color": "red" } }))
  const next: StyleSpecification = { ...style, layers }
  next.layers[63] = { id: "layer-63", type: "background", paint: { "background-color": ["get", "color"] } }
  expect(apply(next)).toBe(false)
  next.layers[63] = { id: "layer-63", type: "background" }
  expect(apply(next)).toBe(false)
  next.layers[63] = style.layers[63]
  order.reverse()
  expect(apply(next)).toBe(false)
  expect(setPaintProperty).not.toHaveBeenCalled()
})
