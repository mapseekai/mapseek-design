// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { setWorkbenchLocale } from "../i18n"
import * as mapNotes from "../lib/map-design-notes"
import MapDesignTools, { type MapDesignHost } from "./MapDesignTools"
import { PickedStyleFields } from "./PickedStyleFields"

const highlight = vi.hoisted(() => vi.fn())
vi.mock("../lib/map-design-highlight", () => ({ useFeatureHighlight: highlight }))
vi.mock("maplibre-gl", () => ({
  Marker: class {
    element: HTMLElement
    constructor({ element }: { element: HTMLElement }) { this.element = element }
    setLngLat() { return this }
    addTo(map: { getContainer(): HTMLElement }) {
      map.getContainer().append(this.element)
      return this
    }
    remove() { this.element.remove() }
  },
}))
afterEach(cleanup)

function renderPick() {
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
  const onPrompt = vi.fn()
  render(<MapDesignTools tab="pick" map={map} busy={false} ready
    getSnapshot={() => ({ style, revision })} apply={apply} onError={onError} onPrompt={onPrompt}
    onPickPreview={vi.fn()} history={[]} historyIndex={0} previewIndex={null}
    onPreview={vi.fn()} replace={vi.fn()} />)
  const pick = (next: string) => act(() => { id = next; click() })
  const opacity = () => screen.getByLabelText<HTMLInputElement>("fill-opacity", { selector: "[data-slot=input-number-input]" })
  pick("river")
  return { apply, onError, onPrompt, opacity, pick, container, map }
}

it("edits the picked layer directly even when chat is available", async () => {
  const { apply, onPrompt, opacity } = renderPick()
  expect(screen.queryByRole("button", { name: /AI/i })).toBeNull()
  fireEvent.change(opacity(), { target: { value: "0.4" } })
  fireEvent.blur(opacity())
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
  expect(opacity().value).toBe("1")
  expect(apply).not.toHaveBeenCalled()

  fireEvent.change(opacity(), { target: { value: "0.6" } })
  fireEvent.blur(opacity())
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Apply changes" })) })
  expect(apply).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    transaction: { operations: [expect.objectContaining({
      op: "setLayerProperties", layerId: "river", paint: { "fill-opacity": 0.6 },
    })] },
  }))
  expect(onPrompt).not.toHaveBeenCalled()
})

function setup(overlap = false) {
  const { apply, onError, opacity, pick, container, map } = renderPick()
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

it.each(["Cancel", "Discard and switch", "Apply and switch"])("guards pending edits on a new pick: %s", async action => {
  const { dialog, apply, opacity } = setup()
  expect(apply).not.toHaveBeenCalled()
  await act(async () => { fireEvent.click(dialog.getByText(action)) })
  expect(apply).toHaveBeenCalledTimes(action === "Apply and switch" ? 1 : 0)
  expect(screen.getByText(action === "Cancel" ? "river" : "park")).toBeTruthy()
  expect(opacity().value).toBe(action === "Cancel" ? "0.4" : "1")
})

it("keeps the draft until an overlapping replacement is selected and confirmed", () => {
  const { dialog, apply, opacity } = setup(true)
  fireEvent.click(dialog.getByText("Cancel"))
  expect(apply).not.toHaveBeenCalled()
  expect(opacity().value).toBe("0.4")
  expect(screen.getByText("river")).toBeTruthy()
})

it("retains the original selection and draft when applying fails", async () => {
  const { dialog, apply, opacity, onError } = setup()
  apply.mockRejectedValueOnce(new Error("save failed"))
  await act(async () => { fireEvent.click(dialog.getByText("Apply and switch")) })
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

it("opens the coordinate editor and submits the saved note to chat", async () => {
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
  const onPrompt = vi.fn()
  const key = "mapseek-design:notes:note-test"
  const view = render(<MapDesignTools tab="notes" map={map} busy={false} ready
    onPrompt={onPrompt} noteKey={() => key}
    getSnapshot={() => ({ style, revision: 1 })} apply={vi.fn()} onError={vi.fn()}
    onPickPreview={vi.fn()} history={[]} historyIndex={0} previewIndex={null}
    onPreview={vi.fn()} replace={vi.fn()} />)
  act(() => click())
  const field = within(container).getByLabelText("Note content")
  expect(view.container.querySelector("textarea")).toBeNull()
  expect(within(container).queryByText("Locate")).toBeNull()
  expect(container.textContent).not.toContain("121.00000")
  fireEvent.keyDown(field, { key: "Escape" })
  expect(container.querySelector("textarea")).toBeNull()
  expect(view.getByText(/Notes · 0/)).toBeTruthy()
  act(() => click())
  const popup = within(container)
  const submit = popup.getByText<HTMLButtonElement>("Submit to chat")
  expect(submit.disabled).toBe(true)
  fireEvent.change(popup.getByLabelText("Note content"), { target: { value: " 调整颜色 " } })
  try {
    await act(async () => { fireEvent.click(submit) })
    const notes = JSON.parse(localStorage.getItem(key) ?? "null")
    expect(notes).toEqual([expect.objectContaining({ text: "调整颜色", target: { anchor: [121, 31] } })])
    expect(onPrompt).toHaveBeenCalledExactlyOnceWith({ notes })
    expect(popup.queryByLabelText("Note content")).toBeNull()
  } finally {
    localStorage.removeItem(key)
  }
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
  const rows = vi.spyOn(mapNotes, "noteLabel")
  try {
    const view = render(<MapDesignTools tab="notes" map={map} busy={false} ready
      noteKey={() => key} readNotes={() => notes}
      getSnapshot={() => ({ style, revision: 1 })} apply={vi.fn()} onError={vi.fn()}
      onPickPreview={vi.fn()} history={[]} historyIndex={0} previewIndex={null}
      onPreview={vi.fn()} replace={vi.fn()} />)
    fireEvent.click(view.getByText(/^1\. Location note/))
    const field = () => within(container).getByLabelText<HTMLTextAreaElement>("Note content")
    expect(rows.mock.calls.length).toBeGreaterThanOrEqual(50)
    rows.mockClear()
    for (const value of ["d", "dr", "draft"]) fireEvent.change(field(), { target: { value } })
    expect(rows).not.toHaveBeenCalled()
    await act(() => setWorkbenchLocale("zh"))
    expect(view.getAllByText("标为已处理")).toHaveLength(50)
    await act(() => setWorkbenchLocale("en"))
    fireEvent.click(view.getByText(/^50\. Location note/))
    expect(field().value).toBe("note 49")
    fireEvent.change(field(), { target: { value: "edited" } })
    await act(async () => { fireEvent.click(within(container).getByText("Save note")) })
    expect(JSON.parse(localStorage.getItem(key) ?? "null")).toEqual([...notes.slice(0, 49), { ...notes[49], text: "edited" }])
  } finally {
    rows.mockRestore()
    await setWorkbenchLocale("en")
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
  const popup = within(container).getByRole("dialog", { name: "Select overlapping feature" })
  expect(view.container.querySelector('[aria-label="Picked feature"]')).toBeNull()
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
  expect(within(view.container).getByLabelText("Edit scope")).toBeTruthy()
  act(() => click())
  const road = within(container).getByText("road_fill_surface · motorway")
  fireEvent.mouseEnter(road)
  fireEvent.mouseLeave(road)
  expect(highlight).toHaveBeenLastCalledWith(map, expect.objectContaining({ layer: { id: "park_outline" } }), false)
  fireEvent.click(within(container).getByLabelText("Close overlapping feature selection"))
  container.remove()
  const trigger = screen.getByRole("combobox", { name: "Picked feature" })
  fireEvent.click(trigger)
  const list = await screen.findByRole("listbox")
  expect(list.textContent).not.toMatch(/coalesce|Main Street|get,class/)
  expect(within(list).getByText("park_outline")).toBeTruthy()
  expect(within(list).getByText("road_casing_surface")).toBeTruthy()
  const second = within(list).getByText("road_fill_surface · motorway (2)")
  expect(second.title).toBe(ids[1])
  fireEvent.keyDown(within(list).getByRole("option", { name: second.textContent ?? "" }), { key: "Enter" })
  expect(screen.getByRole("combobox", { name: "Picked feature" }).title).toBe(ids[1])
})

it("only includes selected notes that survive a local or cross-tab deletion", async () => {
  const style = { id: "selected", version: 8 as const, sources: {}, layers: [] }
  const key = "mapseek-design:notes:selected"
  const notes = ["one", "two", "three"].map(id => ({
    id, text: id, scope: "location", resolved: false, target: { anchor: [1, 2] },
  }))
  localStorage.setItem(key, JSON.stringify(notes))
  const onPrompt = vi.fn()
  const onNotesChanged = vi.fn()
  try {
    const container = document.createElement("div")
    const map = {
      getContainer: () => container, getCanvas: () => document.createElement("canvas"),
      project: () => ({ x: 80, y: 90 }), easeTo: vi.fn(), on: vi.fn(), off: vi.fn(),
    } as unknown as MapDesignHost["map"]
    render(<MapDesignTools tab="notes" map={map} busy={false} ready
      onPrompt={onPrompt} onNotesChanged={onNotesChanged}
      getSnapshot={() => ({ style, revision: 1 })} apply={vi.fn()} onError={vi.fn()}
      onPickPreview={vi.fn()} history={[]} historyIndex={0} previewIndex={null}
      onPreview={vi.fn()} replace={vi.fn()} />)
    const send = () => screen.getByRole<HTMLButtonElement>("button", { name: /^Add selected notes to chat/ })
    fireEvent.click(screen.getByLabelText("Select note 1"))
    await act(async () => { fireEvent.click(screen.getAllByText("Delete")[0]) })
    expect(send().disabled).toBe(true)
    for (const i of [1, 2]) fireEvent.click(screen.getByLabelText("Select note " + i))
    fireEvent.click(screen.getAllByText("Edit")[1])
    localStorage.setItem(key, JSON.stringify(notes.slice(2)))
    fireEvent(window, new StorageEvent("storage", { key }))
    expect(send().disabled).toBe(true)
    fireEvent.click(within(container).getByText("Cancel"))
    fireEvent.click(send())
    expect(onPrompt).toHaveBeenCalledOnce()
    expect(onNotesChanged).toHaveBeenLastCalledWith([notes[2]])
    expect(onPrompt).toHaveBeenCalledWith({ notes: [notes[2]] })
  } finally {
    localStorage.removeItem(key)
  }
})

it("keeps valid history accessible when an invalid revision has an object name", () => {
  const first = { id: "city", name: "base", version: 8 as const, sources: {}, layers: [] }
  const bad = { ...first, name: { label: "untrusted" } as unknown as string }
  const current = { ...first, name: "latest" }
  const preview = vi.fn()
  render(<MapDesignTools tab="history" map={null} busy={false} ready
    getSnapshot={() => ({ style: current, revision: 3 })} apply={vi.fn()} onError={vi.fn()}
    onPickPreview={vi.fn()} history={[first, bad, current].map(item => ({ name: item.name, layerCount: item.layers.length, createdAt: 0, invalid: item === bad }))} historyIndex={2} previewIndex={null}
    onPreview={preview} replace={vi.fn()} />)
  expect(screen.getByText("Untitled map")).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>("button", { name: /Draft 2 · Validation failed/ }).disabled).toBe(true)
  fireEvent.click(screen.getByText("Draft 1"))
  expect(preview).toHaveBeenCalledWith(0)
  expect(bad.name).toEqual({ label: "untrusted" })
})

it("keeps marker numbers while sorting history by creation time and showing live draft status", () => {
  const style = { id: "timeline", version: 8 as const, sources: {}, layers: [] }
  const base = { scope: "location" as const, target: { anchor: [0, 0] as [number, number] }, resolved: false }
  const notes = [
    { ...base, id: "a", text: "旧记录" },
    { ...base, id: "b", text: "调整水系", createdAt: 1000, resolved: true },
    { ...base, id: "c", text: "调整道路", createdAt: 3000 },
    { ...base, id: "d", text: "调整公园", createdAt: 2000 },
  ]
  const history = (attached: typeof notes) => (
    <MapDesignTools tab="notes" map={null} busy={false} ready
      attachedNotes={attached} readNotes={() => notes} noteKey={() => "timeline"}
      getSnapshot={() => ({ style, revision: 1 })} apply={vi.fn()} onError={vi.fn()}
      onPickPreview={vi.fn()} history={[]} historyIndex={0} previewIndex={null}
      onPreview={vi.fn()} replace={vi.fn()} />
  )
  const view = render(history([notes[2]]))
  const rows = within(screen.getByLabelText("Notes timeline")).getAllByRole("listitem")
  expect(rows.map(row => row.querySelector("p")?.textContent)).toEqual(["调整道路", "调整公园", "调整水系", "旧记录"])
  expect(rows.map(row => row.hasAttribute("data-completed"))).toEqual([false, false, true, false])
  expect(rows[0].closest('[data-slot="timeline"]')).toBeTruthy()
  expect(rows[0].querySelector('[data-slot="timeline-date"]')?.getAttribute("datetime")).toBe(new Date(3000).toISOString())
  expect(rows[0].textContent).toContain("3. Location note")
  expect(rows[0].textContent).toContain("Attached")
  expect(rows[1].textContent).toContain("Unresolved")
  expect(rows[2].textContent).toContain("Resolved")
  expect(rows[3].textContent).toContain("Unknown time")
  view.rerender(history([]))
  expect(rows[0].textContent).toContain("Unresolved")
})

it("reveals only the selected processed marker and hides it when the popup closes", () => {
  const container = document.createElement("div")
  const canvas = document.createElement("canvas")
  const map = {
    getContainer: () => container, getCanvas: () => canvas, easeTo: vi.fn(),
    project: () => ({ x: 100, y: 90 }), on: vi.fn(), off: vi.fn(),
  }
  const style = { id: "markers", version: 8 as const, sources: {}, layers: [] }
  const notes = ["河流", "道路", "公园"].map((text, i) => ({
    id: String(i), text, resolved: i !== 1, scope: "location" as const,
    target: { anchor: [i, 30] as [number, number] },
  }))
  render(<MapDesignTools tab="notes" map={map as unknown as MapDesignHost["map"]} busy={false} ready
    readNotes={() => notes} noteKey={() => "markers"}
    getSnapshot={() => ({ style, revision: 1 })} apply={vi.fn()} onError={vi.fn()}
    onPickPreview={vi.fn()} history={[]} historyIndex={0} previewIndex={null}
    onPreview={vi.fn()} replace={vi.fn()} />)
  const markers = () => within(container).queryAllByLabelText(/^Note \d+:/).map(el => el.textContent)
  expect(markers()).toEqual(["2"])
  fireEvent.click(screen.getByText("河流"))
  expect(map.easeTo).toHaveBeenCalledWith({ center: [0, 30] })
  expect(markers()).toEqual(["1", "2"])
  fireEvent.click(screen.getByText("3. Location note"))
  expect(markers()).toEqual(["2", "3"])
  fireEvent.click(within(container).getByText("Cancel"))
  expect(markers()).toEqual(["2"])
})

it("shows version times newest first and restores the original preview index after undo", async () => {
  const history = ["初稿", "道路", "水系"].map(name => ({
    id: "city", name, version: 8 as const, sources: {}, layers: [],
  }))
  const onPreview = vi.fn()
  const replace = vi.fn()
  const panel = (previewIndex: number | null) => (
    <MapDesignTools tab="history" map={null} busy={false} ready
      getSnapshot={() => ({ style: history[1], revision: 9 })} apply={vi.fn()} onError={vi.fn()}
      onPickPreview={vi.fn()} history={history.map(({ name }, i) => ({ name, layerCount: 0, createdAt: (i+1)*1000, invalid: false }))}
      previewStyle={previewIndex === null ? undefined : history[previewIndex]} historyIndex={1}
      previewIndex={previewIndex} onPreview={onPreview} replace={replace} />
  )
  const view = render(panel(null))
  const list = screen.getByLabelText("Versions timeline")
  expect(list.getAttribute("data-slot")).toBe("timeline")
  const rows = within(list).getAllByRole("listitem")
  expect(rows.map(row => row.querySelector("button")?.textContent)).toEqual(["Draft 3", "Draft 2", "Draft 1"])
  expect(rows[0].querySelector("time")?.dateTime).toBe(new Date(3000).toISOString())
  expect(rows[1].textContent).toContain("Current version")
  fireEvent.click(screen.getByText("Draft 1"))
  expect(onPreview).toHaveBeenCalledWith(0)
  expect(replace).not.toHaveBeenCalled()
  view.rerender(panel(0))
  expect(rows[2].textContent).toContain("Previewing")
  expect(rows[1].textContent).toContain("Current version")
  fireEvent.click(screen.getByText("Back to current draft"))
  expect(onPreview).toHaveBeenLastCalledWith(null)
  await act(async () => { fireEvent.click(screen.getByText("Restore as new draft")) })
  expect(replace).toHaveBeenCalledWith(history[0], 9, true)
})
