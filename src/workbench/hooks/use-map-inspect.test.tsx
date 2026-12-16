// @vitest-environment jsdom
import { act, cleanup, fireEvent, renderHook, screen, waitFor } from "@testing-library/react"
import type { IControl, Map as MapLibreMap, StyleSpecification } from "maplibre-gl"
import { afterEach, expect, it, vi } from "vitest"
import { useMapInspect } from "./use-map-inspect"

// Run the installed plugin source without its UMD wrapper in Vitest's SSR runner.
vi.mock(
  "@maplibre/maplibre-gl-inspect",
  async () => import("@maplibre/maplibre-gl-inspect/lib/MaplibreInspect"),
)

vi.mock("maplibre-gl", () => ({
  Popup: class {
    node?: HTMLElement
    onOpen?: () => void
    once(_event: string, callback: () => void) {
      this.onOpen = callback
      return this
    }
    setLngLat() {
      return this
    }
    setDOMContent(node: HTMLElement) {
      this.node = node
      return this
    }
    addTo() {
      if (this.node) document.body.append(this.node)
      this.onOpen?.()
      this.onOpen = undefined
      return this
    }
    remove() {
      this.node?.remove()
      return this
    }
  },
}))

afterEach(cleanup)

it("inspects inline vector tiles without replacing their style and restores layer selection", async () => {
  const style: StyleSpecification = {
    version: 8,
    sources: { buildings: { type: "vector", tiles: ["https://fixture.invalid/{z}/{x}/{y}.pbf"] } },
    layers: [
      { id: "buildings-fill", type: "fill", source: "buildings", "source-layer": "buildings" },
    ],
  }
  let renderedStyle = style
  const canvas = document.createElement("canvas")
  const handlers = new Map<string, Set<(event?: unknown) => void>>()
  const controls = new Set<IControl>()
  const map = {
    getStyle: () => renderedStyle,
    getZoom: () => 14,
    getCanvas: () => canvas,
    setStyle: vi.fn((value: StyleSpecification) => {
      renderedStyle = value
    }),
    queryRenderedFeatures: () =>
      renderedStyle.layers.some((layer) => layer.id === "buildings-fill")
        ? [
            {
              type: "Feature",
              id: 7,
              geometry: { type: "Polygon", coordinates: [] },
              properties: { name: "验收建筑" },
              layer: style.layers[0],
            },
          ]
        : [],
    on(event: string, callback: (event?: unknown) => void) {
      let set = handlers.get(event)
      if (!set) {
        set = new Set()
        handlers.set(event, set)
      }
      set.add(callback)
      return this
    },
    off(event: string, callback: (event?: unknown) => void) {
      handlers.get(event)?.delete(callback)
      return this
    },
    addControl(control: IControl) {
      controls.add(control)
      document.body.append(control.onAdd(this as unknown as MapLibreMap))
      return this
    },
    hasControl: (control: IControl) => controls.has(control),
    removeControl(control: IControl) {
      control.onRemove(this as unknown as MapLibreMap)
      controls.delete(control)
      return this
    },
  }
  const select = vi.fn()
  const props = {
    map: map as unknown as MapLibreMap,
    mapStyle: style,
    inspectModeEnabled: false,
    onLayerSelect: select,
  }
  const view = renderHook((value) => useMapInspect(value), { initialProps: props })
  expect(controls.size).toBe(0)
  view.rerender({ ...props, inspectModeEnabled: true })
  await waitFor(() => expect(controls.size).toBe(1))
  expect(map.getStyle()).toEqual(style)
  expect(map.setStyle).not.toHaveBeenCalled()
  const point = { point: { x: 10, y: 10 }, lngLat: { lng: 116.4, lat: 39.9 } }
  await act(async () => {
    handlers.get("mousemove")?.forEach((handler) => handler({ ...point, type: "mousemove" }))
  })
  expect(await screen.findByRole("cell", { name: "验收建筑" })).toBeTruthy()
  expect(select).not.toHaveBeenCalled()
  view.rerender(props)
  await act(async () => {
    handlers.get("click")?.forEach((handler) => handler({ ...point, type: "click" }))
  })
  fireEvent.click(await screen.findByText("buildings-fill"))
  expect(select).toHaveBeenCalledWith(0)
  expect(map.setStyle).not.toHaveBeenCalled()
  view.unmount()
  expect(controls.size).toBe(0)
  expect([...handlers.values()].every((callbacks) => callbacks.size === 0)).toBe(true)
})
