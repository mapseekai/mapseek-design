// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import MapDesignTools, { type MapDesignHost } from "./MapDesignTools"
import { PickedStyleFields } from "./PickedStyleFields"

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
  const opacity = () => screen.getByLabelText<HTMLInputElement>("fill-opacity", { selector: "input[type=number]" })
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

it("uses grouped fixed controls with evaluated line values and never edits the original expression", () => {
  const layer = {
    id: "boundary_country", type: "line" as const, source: "data",
    paint: { "line-width": ["get", "width"] as ["get", string], "line-opacity": 0.75 },
  }
  const onChange = vi.fn()
  const props = { layer, rendered: { id: layer.id, paint: { "line-width": 3 } }, disabled: false, changes: {}, onChange }
  const view = render(<PickedStyleFields {...props} scope="layer" />)
  const common = within(screen.getByRole("region", { name: "Common styles" }))
  expect(common.getByLabelText("line-opacity", { selector: "[data-slot=slider]" })).toBeTruthy()
  expect(common.getByLabelText<HTMLInputElement>("line-width").value).toBe("3")
  expect(screen.queryByText("JSON")).toBeNull()
  expect(screen.queryByRole("button", { name: "Value options" })).toBeNull()
  expect(onChange).not.toHaveBeenCalled()
  fireEvent.change(common.getByLabelText("line-opacity", { selector: "input[type=number]" }), { target: { value: "0.6" } })
  expect(onChange).toHaveBeenCalledExactlyOnceWith("line-opacity", 0.6)
  expect(layer.paint["line-width"]).toEqual(["get", "width"])
  const details = screen.getByRole("button", { name: "Cap and join" })
  expect(details.getAttribute("aria-expanded")).toBe("false")
  fireEvent.click(details)
  expect(details.getAttribute("aria-expanded")).toBe("true")
  view.rerender(<PickedStyleFields {...props} scope="feature" />)
  expect(screen.queryByLabelText("line-dasharray")).toBeNull()
})

it("opens the coordinate editor on the map, leaving only the list in the notes panel", () => {
  const canvas = document.createElement("canvas")
  const container = document.createElement("div")
  container.append(canvas)
  let click: () => void
  const map = {
    getContainer: () => container,
    getCanvas: () => canvas,
    project: () => ({ x: 80, y: 90 }),
    on: (name: string, handler: (event: unknown) => void) => {
      if (name === "click") click = () => handler({ point: { x: 80, y: 90 }, lngLat: { lng: 121, lat: 31 } })
    },
    off: vi.fn(),
    queryRenderedFeatures: () => [],
  } as unknown as MapDesignHost["map"]
  const style = { id: "note-test", version: 8 as const, sources: {}, layers: [] }
  const view = render(<MapDesignTools tab="notes" map={map} busy={false} ready
    getSnapshot={() => ({ style, revision: 1 })} apply={vi.fn()} onError={vi.fn()}
    onPickPreview={vi.fn()} history={[]} historyIndex={0} previewIndex={null}
    onPreview={vi.fn()} replace={vi.fn()} />)
  act(() => click())
  const field = within(container).getByLabelText("批注内容")
  expect(view.container.querySelector("textarea")).toBeNull()
  expect(within(container).queryByText("定位")).toBeNull()
  expect(container.textContent).not.toContain("121.00000")
  fireEvent.keyDown(field, { key: "Escape" })
  expect(container.querySelector("textarea")).toBeNull()
  expect(view.getByText(/批注 · 0/)).toBeTruthy()
})

it("keeps 50 note rows cached while typing and saves only the next selected target", async () => {
  const container = document.createElement("div")
  const map = {
    getContainer: () => container, getCanvas: () => document.createElement("canvas"),
    project: () => ({ x: 80, y: 90 }), easeTo: vi.fn(), on: vi.fn(), off: vi.fn(),
  } as unknown as MapDesignHost["map"]
  const style = { id: "many-notes", version: 8 as const, sources: {}, layers: [] }
  const key = "mapseek-design:notes:many-notes"
  const notes = Array.from({ length: 50 }, (_, i) => ({
    id: String(i), text: "note " + i, resolved: false, scope: "location" as const,
    target: { anchor: [i, 0] as [number, number] },
  }))
  localStorage.setItem(key, JSON.stringify(notes))
  const rows = vi.spyOn(notes, "map")
  try {
    const view = render(<MapDesignTools tab="notes" map={map} busy={false} ready
      noteKey={() => key} readNotes={() => notes}
      getSnapshot={() => ({ style, revision: 1 })} apply={vi.fn()} onError={vi.fn()}
      onPickPreview={vi.fn()} history={[]} historyIndex={0} previewIndex={null}
      onPreview={vi.fn()} replace={vi.fn()} />)
    fireEvent.click(view.getByText(/^1\. 位置批注/))
    const field = () => within(container).getByLabelText<HTMLTextAreaElement>("批注内容")
    rows.mockClear()
    for (const value of ["d", "dr", "draft"]) fireEvent.change(field(), { target: { value } })
    expect(rows).not.toHaveBeenCalled()
    fireEvent.click(view.getByText(/^50\. 位置批注/))
    expect(field().value).toBe("note 49")
    fireEvent.change(field(), { target: { value: "edited" } })
    await act(async () => { fireEvent.click(within(container).getByText("保存批注")) })
    expect(JSON.parse(localStorage.getItem(key) ?? "null")).toEqual([...notes.slice(0, 49), { ...notes[49], text: "edited" }])
  } finally {
    rows.mockRestore()
    localStorage.removeItem(key)
  }
})
