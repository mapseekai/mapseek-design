// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import MapDesignTools, { type MapDesignHost } from "./MapDesignTools"

vi.mock("../lib/map-design-highlight", () => ({ useFeatureHighlight: () => {} }))
vi.mock("maplibre-gl", () => ({
  Marker: class {
    setLngLat() { return this }
    addTo() { return this }
    remove() {}
  },
}))
afterEach(cleanup)

function setup() {
  const canvas = document.createElement("canvas")
  let click: () => void
  let id = "river"
  const map = {
    getCanvas: () => canvas,
    on: (_: string, handler: (e: unknown) => void) => {
      click = () => handler({ point: { x: 0, y: 0 }, lngLat: { lng: 0, lat: 0 } })
    },
    off: vi.fn(),
    queryRenderedFeatures: () => id ? [{
      source: "data", layer: { id }, properties: {},
      geometry: { type: "Polygon", coordinates: [[[0,0],[1,0],[1,1],[0,0]]] },
    }] : [],
  } as unknown as MapDesignHost["map"]
  const style = {
    id: "test", version: 8 as const, sources: {},
    layers: ["river", "park"].map(id => ({
      id, type: "fill" as const, source: "data", paint: { "fill-opacity": 1 },
    })),
  }
  let revision = 1
  const apply = vi.fn(async () => { revision++ })
  const onError = vi.fn()
  render(<MapDesignTools tab="pick" map={map} busy={false} ready
    getSnapshot={() => ({ style, revision })} apply={apply} onError={onError}
    onPickPreview={vi.fn()} history={[]} historyIndex={0} previewIndex={null}
    onPreview={vi.fn()} replace={vi.fn()} />)
  const pick = (next: string) => act(() => { id = next; click() })
  const opacity = () => screen.getByLabelText<HTMLInputElement>("fill-opacity")
  pick("river")
  fireEvent.change(opacity(), { target: { value: "0.4" } })
  pick("")
  pick("river")
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(opacity().value).toBe("0.4")
  pick("park")
  return { apply, onError, opacity, dialog: within(screen.getByRole("dialog")) }
}

it.each(["取消", "放弃并切换", "应用并切换"])("guards pending edits on a new pick: %s", async action => {
  const { dialog, apply, opacity } = setup()
  expect(apply).not.toHaveBeenCalled()
  await act(async () => { fireEvent.click(dialog.getByText(action)) })
  expect(apply).toHaveBeenCalledTimes(action === "应用并切换" ? 1 : 0)
  expect(screen.getByText(action === "取消" ? "river" : "park")).toBeTruthy()
  expect(opacity().value).toBe(action === "取消" ? "0.4" : "1")
})

it("retains the original selection and draft when applying fails", async () => {
  const { dialog, apply, opacity, onError } = setup()
  apply.mockRejectedValueOnce(new Error("save failed"))
  await act(async () => { fireEvent.click(dialog.getByText("应用并切换")) })
  expect(onError).toHaveBeenCalledWith("save failed")
  expect(screen.getByText("river")).toBeTruthy()
  expect(opacity().value).toBe("0.4")
})
