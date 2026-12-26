// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import MapDesignTools, { type MapDesignHost } from "./MapDesignTools"
import { PickedStyleFields } from "./PickedStyleFields"

const highlight = vi.hoisted(() => vi.fn())
vi.mock("../lib/map-design-highlight", () => ({ useFeatureHighlight: highlight }))
vi.mock("maplibre-gl", () => ({
  Marker: class {
    setLngLat() { return this }
    addTo() { return this }
    remove() {}
  },
}))
afterEach(cleanup)

function setup(overlap = false) {
  const container = document.createElement("div")
  const canvas = document.createElement("canvas")
  let click: () => void
  let id = "river"
  const map = {
    getCanvas: () => canvas,
    getContainer: () => container,
    project: () => ({ x: 10, y: 20 }),
    on: (name: string, handler: (e: unknown) => void) => {
      if (name !== "click") return
      click = () => handler({ point: { x: 0, y: 0 }, lngLat: { lng: 0, lat: 0 } })
    },
    off: vi.fn(),
    queryRenderedFeatures: () => id ? id.split(",").map(id => ({
      source: "data", layer: { id }, properties: {},
      geometry: { type: "Polygon", coordinates: [[[0,0],[1,0],[1,1],[0,0]]] },
    })) : [],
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
  const opacity = () => screen.getByLabelText<HTMLInputElement>("fill-opacity", { selector: "[data-slot=input-number-input]" })
  pick("river")
  fireEvent.change(opacity(), { target: { value: "0.4" } })
  pick("")
  pick("river")
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(opacity().value).toBe("0.4")
  if (overlap) {
    pick("river,park")
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(opacity().value).toBe("0.4")
    const park = within(container).getByText("park")
    fireEvent.mouseEnter(park)
    expect(highlight).toHaveBeenLastCalledWith(map, expect.objectContaining({ layer: { id: "park" } }), true)
    expect(opacity().value).toBe("0.4")
    fireEvent.mouseLeave(park)
    expect(highlight).toHaveBeenLastCalledWith(map, null, false)
    fireEvent.click(within(container).getByText("river"))
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(opacity().value).toBe("0.4")
    pick("river,park")
    fireEvent.click(within(container).getByText("park"))
  } else pick("park")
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

it("keeps the draft until an overlapping replacement is selected and confirmed", () => {
  const { dialog, apply, opacity } = setup(true)
  fireEvent.click(dialog.getByText("取消"))
  expect(apply).not.toHaveBeenCalled()
  expect(opacity().value).toBe("0.4")
  expect(screen.getByText("river")).toBeTruthy()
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
  fireEvent.change(common.getByLabelText("line-opacity", { selector: "[data-slot=input-number-input]" }), { target: { value: "0.6" } })
  expect(onChange).toHaveBeenCalledExactlyOnceWith("line-opacity", 0.6)
  const width = common.getByLabelText("line-width")
  fireEvent.change(width, { target: { value: "3.125" } })
  expect(onChange).toHaveBeenLastCalledWith("line-width", 3.125)
  fireEvent.change(width, { target: { value: "" } })
  expect(onChange).toHaveBeenLastCalledWith("line-width", "")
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

it("shows compact layer names and selects by the original candidate key", async () => {
  const ids = [
    "road_fill_surface_all_,get,class,motorway_!,coalesce,get,ramp,0,1",
    "road_fill_surface_all_,get,class,motorway_,coalesce,get,ramp,0,1",
    "road_casing_surface_any_all,!in,get,class,literal,motorway,trunk",
    "park_outline",
  ]
  const canvas = document.createElement("canvas")
  const container = document.createElement("div")
  container.append(canvas)
  canvas.tabIndex = 0
  document.body.append(container)
  let click: () => void
  let move: () => void
  const project = vi.fn(() => ({ x: 120, y: 80 }))
  Object.defineProperties(container, { clientWidth: { value: 640 }, clientHeight: { value: 400 } })
  const map = {
    getCanvas: () => canvas, getContainer: () => container, project,
    on: (name: string, handler: (event: unknown) => void) => {
      if (name === "move") move = () => handler({})
      if (name === "click") click = () => handler({ point: { x: 0, y: 0 }, lngLat: { lng: 0, lat: 0 } })
    },
    off: vi.fn(),
    queryRenderedFeatures: () => ids.map(id => ({
      source: "data", layer: { id }, properties: { name: "Main Street" },
      geometry: { type: "Point", coordinates: [0, 0] },
    })),
  } as unknown as MapDesignHost["map"]
  const style = { id: "test", version: 8 as const, sources: {},
    layers: ids.map(id => ({ id, type: "line" as const, source: "data" })) }
  const view = render(<MapDesignTools tab="pick" onPickPreview={vi.fn()} map={map} busy={false} ready
    getSnapshot={() => ({ style, revision: 1 })} apply={vi.fn()} onError={vi.fn()}
    history={[]} historyIndex={0} previewIndex={null} onPreview={vi.fn()} replace={vi.fn()} />)
  act(() => click())
  const popup = within(container).getByRole("dialog", { name: "选择叠加对象" })
  expect(view.container.querySelector('[aria-label="拾取对象"]')).toBeNull()
  expect(popup.style.transform).toBe("translate(142px, 80px)")
  project.mockReturnValue({ x: 620, y: 100 })
  act(() => move())
  expect(popup.style.transform).toBe("translate(598px, 100px)")
  const buttons = within(popup).getAllByRole("button").slice(1)
  expect(document.activeElement).toBe(buttons[0])
  fireEvent.mouseEnter(buttons[0])
  expect(highlight).toHaveBeenLastCalledWith(map, expect.objectContaining({ layer: { id: ids[0] } }), true)
  fireEvent.mouseLeave(buttons[0])
  expect(highlight).toHaveBeenLastCalledWith(map, null, false)
  fireEvent.keyDown(buttons[0], { key: "ArrowDown" })
  expect(highlight).toHaveBeenLastCalledWith(map, expect.objectContaining({ layer: { id: ids[1] } }), true)
  expect(document.activeElement).toBe(buttons[1])
  fireEvent.keyDown(buttons[1], { key: "Escape" })
  expect(container.contains(popup)).toBe(false)
  expect(highlight).toHaveBeenLastCalledWith(map, null, false)
  expect(document.activeElement).toBe(canvas)
  act(() => click())
  const loader = vi.fn()
  const observer = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (node instanceof HTMLElement && node.querySelector("[data-mapseek-loading]")) loader()
    }
  })
  observer.observe(view.container, { childList: true, subtree: true })
  fireEvent.click(within(container).getByText("park_outline"))
  await Promise.resolve()
  observer.disconnect()
  expect(loader).toHaveBeenCalled()
  expect(view.container.querySelector("[data-mapseek-loading]")).toBeNull()
  expect(container.querySelector('[role="dialog"]')).toBeNull()
  expect(within(view.container).getByLabelText("配置作用范围")).toBeTruthy()
  act(() => click())
  const road = within(container).getByText("road_fill_surface · motorway")
  fireEvent.mouseEnter(road)
  fireEvent.mouseLeave(road)
  expect(highlight).toHaveBeenLastCalledWith(map, expect.objectContaining({ layer: { id: "park_outline" } }), false)
  fireEvent.click(within(container).getByLabelText("关闭叠加对象选择"))
  container.remove()
  const trigger = screen.getByRole("combobox", { name: "拾取对象" })
  fireEvent.click(trigger)
  const list = await screen.findByRole("listbox")
  expect(list.textContent).not.toMatch(/coalesce|Main Street|get,class/)
  expect(within(list).getByText("park_outline")).toBeTruthy()
  expect(within(list).getByText("road_casing_surface")).toBeTruthy()
  const second = within(list).getByText("road_fill_surface · motorway (2)")
  expect(second.title).toBe(ids[1])
  fireEvent.keyDown(within(list).getByRole("option", { name: second.textContent ?? "" }), { key: "Enter" })
  expect(screen.getByRole("combobox", { name: "拾取对象" }).title).toBe(ids[1])
})

it("only includes selected notes that survive a local or cross-tab deletion", async () => {
  const style = { id: "selected", version: 8 as const, sources: {}, layers: [] }
  const key = "mapseek-design:notes:selected"
  const notes = ["one", "two", "three"].map(id => ({
    id, text: id, scope: "location", resolved: false, target: { anchor: [1, 2] },
  }))
  localStorage.setItem(key, JSON.stringify(notes))
  const onPrompt = vi.fn()
  try {
    const container = document.createElement("div")
    const map = {
      getContainer: () => container, getCanvas: () => document.createElement("canvas"),
      project: () => ({ x: 80, y: 90 }), easeTo: vi.fn(), on: vi.fn(), off: vi.fn(),
    } as unknown as MapDesignHost["map"]
    render(<MapDesignTools tab="notes" map={map} busy={false} ready
      onPrompt={onPrompt} getSnapshot={() => ({ style, revision: 1 })} apply={vi.fn()} onError={vi.fn()}
      onPickPreview={vi.fn()} history={[]} historyIndex={0} previewIndex={null}
      onPreview={vi.fn()} replace={vi.fn()} />)
    const send = () => screen.getByRole<HTMLButtonElement>("button", { name: "将所选批注加入对话" })
    fireEvent.click(screen.getByLabelText("选择批注 1"))
    await act(async () => { fireEvent.click(screen.getAllByText("删除")[0]) })
    expect(send().disabled).toBe(true)
    for (const i of [1, 2]) fireEvent.click(screen.getByLabelText("选择批注 " + i))
    fireEvent.click(screen.getAllByText("编辑")[1])
    localStorage.setItem(key, JSON.stringify(notes.slice(2)))
    fireEvent(window, new StorageEvent("storage", { key }))
    expect(send().disabled).toBe(true)
    fireEvent.click(within(container).getByText("取消"))
    fireEvent.click(send())
    expect(onPrompt).toHaveBeenCalledOnce()
    expect(onPrompt.mock.calls[0][0]).toContain("three")
    expect(onPrompt.mock.calls[0][0]).not.toContain("two")
  } finally {
    localStorage.removeItem(key)
  }
})
