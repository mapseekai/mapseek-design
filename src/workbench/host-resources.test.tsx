// @vitest-environment jsdom
import { act, fireEvent, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { mountDesignWorkbench, type WorkbenchHost, type WorkbenchResourceContext } from "./index"
import i18n from "./i18n"

vi.mock("./components/MapMaplibreGl", () => ({ default: () => null }))

const mounts: (() => void)[] = []
afterEach(() => {
  for (const dispose of mounts.splice(0)) dispose()
})

async function mount(options: Partial<WorkbenchHost> = {}) {
  await i18n.changeLanguage("en")
  const root = document.createElement("div")
  document.body.append(root)
  const savedStyle = { version: 8 as const, id: "project", sources: {}, layers: [] }
  let editor!: Parameters<NonNullable<WorkbenchHost["actions"]>>[0]
  const host: WorkbenchHost = {
    async createStore(_changed, _confirm, _initial, { open }) {
      open({ savedStyle })
      return { save: vi.fn(), getLatestStyle: async () => savedStyle }
    },
    save: vi.fn(),
    MapView: () => null,
    actions: app => {
      editor = app
      return <button onClick={app.onUndo}>Undo edit</button>
    },
    ...options,
  }
  let unmount!: () => void
  await act(async () => { unmount = mountDesignWorkbench(root, undefined, host) })
  const dispose = () => {
    act(() => unmount())
    root.remove()
  }
  mounts.push(dispose)
  const ui = within(root)
  function switchTo(name: string) {
    fireEvent.click(ui.getByRole("button", { name }))
  }
  switchTo("Data Sources")
  await ui.findByText("Add New Source", {}, { timeout: 5000 })
  return { ui, root, editor, switchTo }
}

function addProject(context: WorkbenchResourceContext) {
  return context.commit({
    ...context.style,
    sources: { places: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
    layers: [{ id: "cities", type: "circle", source: "places" }],
  })
}

it("keeps native controls and mounts only the active resource action, with legacy fallback", async () => {
  const { ui, root, editor, switchTo } = await mount({
    resourceActions: {
      sources: context => <button onClick={() => addProject(context)}>Add project</button>,
      fonts: () => <button>Project fonts</button>,
    },
    sourceLabels: { places: "Project places" },
    resources: (_, panel) => <div>Legacy wrapper{panel}</div>,
  })
  const action = ui.getByText("Add project")
  expect(action.closest("footer")?.previousElementSibling?.contains(ui.getByText("No active sources."))).toBe(true)
  act(() => editor.uiStore.setState({ sourceNames: { places: "External places" } }))
  fireEvent.click(action)
  ui.getByRole("button", { name: "More actions" })
  expect(ui.getByRole("button", { name: /Project places · places/ }).textContent).toMatch(/1 layer/)
  switchTo("Fonts")
  await ui.findByText("Project fonts", {}, { timeout: 5000 })
  expect(ui.queryByText("Add project")).toBeNull()
  ui.getByText("No fonts available.")
  switchTo("Icons")
  await ui.findByText("No icons available.", {}, { timeout: 5000 })
  ui.getByText("Legacy wrapper")
  expect(ui.queryByText("Project fonts")).toBeNull()
  expect(root.querySelector("footer")).toBeNull()
})

it("commits one isolated edit and rejects stale, invalid and unmounted picker results", async () => {
  function actions() {
    let current!: WorkbenchResourceContext
    return {
      sources: (context: WorkbenchResourceContext) => {
        current = context
        return <button disabled={!context.canEdit}>Pick project</button>
      },
      read: () => current,
    }
  }
  const first = actions()
  const second = actions()
  const a = await mount({ resourceActions: { sources: first.sources } })
  const b = await mount({ resourceActions: { sources: second.sources } })
  const initial = first.read()
  initial.style.name = "detached"
  expect(a.editor.state.mapStyle.name).toBeUndefined()
  expect(initial.commit({ ...initial.style, id: "other" })).toBe(false)
  expect(initial.commit({ ...initial.style, layers: [{ id: "bad", type: "circle", source: "missing" }] })).toBe(false)
  act(() => expect(addProject(initial)).toBe(true))
  expect(second.read().style.layers).toEqual([])
  expect(first.read().style.layers).toEqual([{ id: "cities", type: "circle", source: "places" }])
  const added = first.read()
  added.style.layers[0].id = "detached"
  expect(a.editor.state.mapStyle.layers[0].id).toBe("cities")
  fireEvent.click(a.ui.getByText("Undo edit"))
  expect(first.read().style.layers).toEqual([])
  expect(first.read().style.sources).toEqual({})
  expect(addProject(initial)).toBe(false)
  act(() => a.editor.onRedo())
  expect(first.read().style.layers[0].id).toBe("cities")
  expect(first.read().style.sources.places.type).toBe("geojson")
  expect(added.commit(added.style)).toBe(false)
  const pending = second.read()
  b.switchTo("Icons")
  b.switchTo("Data Sources")
  expect(addProject(pending)).toBe(false)
  const late = first.read()
  mounts.shift()?.()
  expect(late.commit({ ...late.style, name: "late" })).toBe(false)
  act(() => expect(addProject(second.read())).toBe(true))
})

it("fits the originating map after a successful pick and ignores obsolete camera requests", async () => {
  let picker!: WorkbenchResourceContext
  const { editor } = await mount({
    resourceActions: { sources: context => {
      picker = context
      return <button>Pick places</button>
    } },
  })
  const map = { fitBounds: vi.fn() } as unknown as Parameters<typeof editor.handleMapLoaded>[0]
  act(() => editor.handleMapLoaded(map))
  const picked = picker
  act(() => expect(addProject(picked)).toBe(true))
  const options = { padding: 32, duration: 0, maxZoom: 16 }
  picked.fitBounds([-80, 30, -75, 35], options)
  expect(map.fitBounds).toHaveBeenCalledWith([-80, 30, -75, 35], options)
  act(() => editor.onUndo())
  picked.fitBounds([-80, 30, -75, 35])
  expect(map.fitBounds).toHaveBeenCalledOnce()
})

it("lets hosts record project links after acceptance and before the draft is written", async () => {
  let picker!: WorkbenchResourceContext
  const links: string[] = []
  const writes: string[][] = []
  const { ui, editor } = await mount({
    async createStore(_changed, _confirm, _initial, { open }) {
      const savedStyle = { version: 8 as const, id: "catalog", sources: {}, layers: [] }
      open({ savedStyle })
      return {
        getLatestStyle: async () => savedStyle,
        save(style) {
          writes.push(links.filter(id => id in style.sources))
          return style
        },
      }
    },
    sourceLabels: (sources): Record<string, string> => "places" in sources ? { places: "Project sites" } : {},
    resourceActions: { sources: context => {
      picker = context
      return <button>Browse places</button>
    } },
  })
  act(() => {
    if (addProject(picker)) links.push("places")
  })
  ui.getByRole("button", { name: /Project sites · places/ })
  await act(() => editor.flushPendingDraft())
  expect(writes).toEqual([["places"]])
  act(() => editor.onUndo())
  await act(() => editor.flushPendingDraft())
  expect(writes).toEqual([["places"], []])
})

it("disables editing while the editor is unavailable and checks again on completion", async () => {
  let picker!: WorkbenchResourceContext
  const { ui, editor } = await mount({
    resourceActions: { sources: context => {
      picker = context
      return <button disabled={!context.canEdit}>Pick source</button>
    } },
  })
  const before = picker
  const button = ui.getByText("Pick source")
  act(() => editor.uiStore.getState().setDraftErrors("code", ["Invalid JSON"]))
  expect(button).toHaveProperty("disabled", true)
  expect(addProject(before)).toBe(false)
  act(() => editor.uiStore.getState().setDraftErrors("code", []))
  act(() => editor.uiStore.getState().setRemoteSaving(true))
  expect(addProject(before)).toBe(false)
  act(() => editor.uiStore.getState().setRemoteSaving(false))
  act(() => editor.previewRevision(0))
  expect(addProject(before)).toBe(false)
  act(() => editor.previewRevision(null))
  act(() => editor.setState({ assistantBusy: true }))
  expect(addProject(before)).toBe(false)
  act(() => editor.setState({ assistantBusy: false }))
  expect(button).toHaveProperty("disabled", false)
  act(() => expect(addProject(picker)).toBe(true))
})

it("shows native resources with no action footer when a host supplies storage only", async () => {
  const { root, ui } = await mount()
  ui.getByText("No active sources.")
  expect(root.querySelector("footer")).toBeNull()
})

it("invalidates a picker when map-only mode or a map tool hides its panel", async () => {
  let current!: WorkbenchResourceContext
  const { editor } = await mount({ resourceActions: { sources: ctx => { current = ctx; return null } } })
  const first = current
  act(() => editor.uiStore.getState().setPanelsVisible(false))
  expect(current.canEdit).toBe(false)
  act(() => editor.uiStore.getState().setPanelsVisible(true))
  expect(addProject(first)).toBe(false)
  const second = current
  act(() => editor.setMapTool("notes"))
  expect(current.canEdit).toBe(false)
  act(() => editor.setMapTool(null))
  expect(addProject(second)).toBe(false)
  act(() => expect(addProject(current)).toBe(true))
})

it("refreshes the active font service without changing the document or another workbench", async () => {
  let context!: WorkbenchResourceContext
  const a = await mount({ fonts: async () => ({}), resourceActions: { fonts: ctx => {
    context = ctx
    return <span>Project fonts</span>
  } } })
  const b = await mount()
  a.switchTo("Fonts")
  await a.ui.findByText("Project fonts", {}, { timeout: 5000 })
  const glyphs = "https://example.test/{fontstack}/{range}.pbf"
  const initial = context
  expect(initial.setFontLabels?.(glyphs, { a: "A" })).toBe(false)
  await act(async () => {
    expect(initial.commit({ ...initial.style, glyphs })).toBe(true)
    expect(initial.setFontLabels?.(glyphs, { a: "A" })).toBe(true)
  })
  expect(a.editor.uiStore.getState().fontNames).toEqual({ a: "A" })
  expect(b.editor.uiStore.getState().fontNames).toEqual({})
  const revision = context.revision
  act(() => { context.setFontLabels?.(glyphs, {}) })
  expect(a.editor.uiStore.getState().spec.$root.glyphs?.values).toEqual([])
  expect(context.revision).toBe(revision)
  a.switchTo("Icons")
  expect(initial.setFontLabels?.(glyphs, { b: "B" })).toBe(false)
})
