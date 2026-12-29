// @vitest-environment jsdom
import { act, cleanup, render, fireEvent, screen } from "@testing-library/react"
import type { Map, LngLat } from "maplibre-gl"
import { afterEach, expect, it, vi } from "vitest"
import "../i18n"
import MapMaplibreGl from "./MapMaplibreGl"
import type { useMapInstance } from "../hooks/use-map-instance"

vi.mock("../hooks/use-label-deduplication", () => ({ useLabelDeduplication: vi.fn() }))
vi.mock("../hooks/use-map-inspect", () => ({ useMapInspect: vi.fn() }))
vi.mock("../hooks/use-map-instance", () => ({ useMapInstance: vi.fn() }))
vi.mock("../lib/maplibre-rtl", () => ({}))
vi.mock("../ui/blocks/map-controls/index", () => ({
  MapControls: ({ onHome }: { onHome(): void }) => <button onClick={onHome}>Home</button>,
}))
vi.mock("../ui/blocks/map-coordinate-status/index", () => ({ MapCoordinateStatus: () => null }))
vi.mock("maplibre-gl", () => ({
  ScaleControl: class {},
  MercatorCoordinate: { fromLngLat: () => ({ x: 0.5, y: 0.5 }) },
}))

afterEach(cleanup)

it("offers a retry after host rendering fails", () => {
  let latest!: Parameters<typeof useMapInstance>[0]
  const useMap: typeof useMapInstance = props => { latest = props; return null }
  render(
    <MapMaplibreGl useMap={useMap} onChange={vi.fn()} onLayerSelect={vi.fn()}
      mapStyle={{ version: 8, layers: [], sources: {} }}
      inspectModeEnabled={false} replaceAccessTokens={style => style} />,
  )
  act(() => latest.onRenderFailure?.(true))
  expect(screen.getByRole("alert").textContent).toContain("Style resources could not be loaded.")
  fireEvent.click(screen.getByRole("button", { name: "Retry" }))
  expect(latest.retry).toBe(1)
  act(() => latest.onRenderFailure?.(false))
  expect(screen.queryByRole("alert")).toBeNull()
})

it("anchors Home to each loaded document despite placeholder events, panning and edits", () => {
  const flyTo = vi.fn()
  const map = {
    flyTo, on: vi.fn(), off: vi.fn(), addControl: vi.fn(), removeControl: vi.fn(),
    getCenter: () => ({ lng: 0, lat: 0 }), getZoom: () => 0,
  } as unknown as Map
  let move: Parameters<typeof useMapInstance>[0]["onChange"]
  const useMap: typeof useMapInstance = props => { move = props.onChange; return map }
  const show = (documentId?: string, x = 0) => (
    <MapMaplibreGl documentId={documentId} useMap={useMap} onChange={vi.fn()} onLayerSelect={vi.fn()}
      mapStyle={{ version: 8, center: [x, 24], zoom: x / 10, layers: [], sources: {} }}
      inspectModeEnabled={false} replaceAccessTokens={style => style} />
  )
  const view = render(show())
  move?.({ center: map.getCenter(), zoom: 0 })
  for (const [id, x] of [["a", 40], ["b", 80]] as const) {
    view.rerender(show(id, x))
    move?.({ center: { lng: 99, lat: 15 } as LngLat, zoom: 10 })
    view.rerender(show(id, 90))
    fireEvent.click(screen.getByText("Home"))
    expect(flyTo).toHaveBeenLastCalledWith(expect.objectContaining({ center: [x, 24], zoom: x / 10 }))
  }
})
