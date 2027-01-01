// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { addStyleLibrary, mountDesignWorkbench, type StyleLibrary, type StyleLibraryImportContext, type WorkbenchHost, type WorkbenchResourceContext } from "./index"
import { parseStyleLibrary, presetId, readPresets } from "./lib/style-library"
import { createDemoHost } from "../../demo/host"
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
  let editor!: import("./components/App").App
  const host: WorkbenchHost = {
    ...options,
    document: {
      async open(_changed, _confirm, _initial, { open }) {
        open({ savedStyle })
        return { save: vi.fn(), getLatestStyle: async () => savedStyle }
      },
      save: vi.fn(),
      ...options.document,
    },
    rendering: { MapView: () => null },
    ui: {
      toolbar: {
        primary: ({ editor: app }) => {
          editor = app
          return <button type="button" onClick={app.onUndo}>Undo edit</button>
        },
      },
    }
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
  async function openAdd(name = "Add New Source") {
    fireEvent.click(await ui.findByRole("button", { name }, { timeout: 5000 }))
    return within(await screen.findByRole("dialog", { name }, { timeout: 5000 }))
  }
  return { ui, root, editor, switchTo, openAdd }
}

function addProject(context: WorkbenchResourceContext) {
  return context.commit({
    ...context.style,
    sources: { places: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
    layers: [{ id: "cities", type: "circle", source: "places" }],
  })
}

it("keeps native controls and mounts only the active resource action", async () => {
  const { ui, root, editor, switchTo, openAdd } = await mount({
    resources: {
      sources: {
        select: context => <button onClick={() => addProject(context)}>Add project</button>,
        labels: { places: "Project places" },
      },
      fonts: { select: () => <button>Project fonts</button> },
    },
  })
  expect(ui.queryByText("Add project")).toBeNull()
  const sources = await openAdd()
  sources.getByRole("tab", { name: "From project", selected: true })
  fireEvent.click(sources.getByRole("tab", { name: "Add manually" }))
  const id = sources.getAllByRole("textbox")[0]
  fireEvent.change(id, { target: { value: "custom-source" } })
  fireEvent.blur(id)
  fireEvent.click(sources.getByRole("tab", { name: "From project" }))
  fireEvent.click(sources.getByRole("tab", { name: "Add manually" }))
  sources.getByDisplayValue("custom-source")
  fireEvent.click(sources.getByRole("tab", { name: "From project" }))
  const action = sources.getByRole("button", { name: "Add project" })
  act(() => editor.uiStore.setState({ sourceNames: { places: "External places" } }))
  fireEvent.click(action)
  const sourceCard = ui.getByRole("button", { name: /Project places · places/ })
  const sourceSection = sourceCard.closest("section")
  expect(sourceSection).toBeTruthy()
  if (sourceSection) within(sourceSection).getByRole("button", { name: "More actions" })
  expect(sourceCard.textContent).toMatch(/1 layer/)
  switchTo("Fonts")
  const fonts = await openAdd("Add font")
  fonts.getByText("Project fonts")
  expect(fonts.queryByText("Add project")).toBeNull()
  fireEvent.click(fonts.getByRole("tab", { name: "Add manually" }))
  fonts.getByRole("textbox", { name: "Glyphs URL" })
  fireEvent.click(fonts.getByRole("button", { name: "Cancel" }))
  switchTo("Icons")
  await ui.findByText("No icons available.", {}, { timeout: 5000 })
  expect(ui.queryByText("Project fonts")).toBeNull()
  expect(root.querySelector("footer")).toBeNull()
  const icons = await openAdd("Add icons")
  expect(icons.queryByRole("tab")).toBeNull()
  icons.getByRole("textbox", { name: "Sprite URL" })
})

it("accepts only the current icon picker and leaves edits and null actions on the native form", async () => {
  const sprite = "https://example.test/icons"
  let picker!: WorkbenchResourceContext
  const { editor, switchTo, openAdd, ui } = await mount({
    resources: {
      sources: { select: () => null },
      icons: {
        select: context => {
          picker = context
          return <button onClick={() => context.commit({ ...context.style, sprite })}>Project icons</button>
        },
      },
    },
  })
  const sources = await openAdd()
  expect(sources.queryByRole("tab")).toBeNull()
  sources.getByText("Source ID")
  fireEvent.click(sources.getByRole("button", { name: "Close" }))
  switchTo("Icons")
  const icons = await openAdd("Add icons")
  const pending = picker
  fireEvent.click(icons.getByRole("tab", { name: "Add manually" }))
  const field = icons.getByRole("textbox", { name: "Sprite URL" })
  fireEvent.change(field, { target: { value: "/my-icons" } })
  fireEvent.click(icons.getByRole("tab", { name: "From project" }))
  expect(pending.commit({ ...pending.style, sprite })).toBe(false)
  fireEvent.click(icons.getByRole("tab", { name: "Add manually" }))
  icons.getByDisplayValue("/my-icons")
  fireEvent.click(icons.getByRole("tab", { name: "From project" }))
  fireEvent.click(icons.getByRole("button", { name: "Project icons" }))
  expect(editor.state.mapStyle.sprite).toBe(sprite)
  fireEvent.click(await ui.findByRole("button", { name: /Sprite sheet/ }))
  const edit = within(await screen.findByRole("dialog", { name: "Edit sprite" }))
  expect(edit.queryByRole("tab")).toBeNull()
  edit.getByDisplayValue(sprite)
})

it("keeps the Chinese manual font form usable when a project plugin is installed", async () => {
  const { openAdd, switchTo, editor } = await mount({ resources: { fonts: { labels: async () => ({}), select: () => <span>项目字体库</span> } } })
  await act(async () => { await i18n.changeLanguage("zh") })
  switchTo("字体")
  const dialog = await openAdd("添加字体")
  dialog.getByText("项目字体库")
  const project = dialog.getByRole("tab", { name: "从项目选择", selected: true })
  act(() => project.focus())
  fireEvent.keyDown(project, { key: "ArrowRight" })
  const manual = dialog.getByRole("tab", { name: "手动添加" })
  await waitFor(() => expect(document.activeElement === manual).toBe(true))
  fireEvent.click(manual)
  const glyphs = "https://example.test/fonts/{fontstack}/{range}.pbf"
  fireEvent.change(dialog.getByRole("textbox", { name: "字体服务地址" }), { target: { value: glyphs } })
  fireEvent.click(dialog.getByRole("button", { name: "添加" }))
  expect(editor.state.mapStyle.glyphs).toBe(glyphs)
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
  const a = await mount({ resources: { sources: { select: first.sources } } })
  const b = await mount({ resources: { sources: { select: second.sources } } })
  await a.openAdd()
  const initial = first.read()
  initial.style.name = "detached"
  expect(a.editor.state.mapStyle.name).toBeUndefined()
  expect(initial.commit({ ...initial.style, id: "other" })).toBe(false)
  expect(initial.commit({ ...initial.style, layers: [{ id: "bad", type: "circle", source: "missing" }] })).toBe(false)
  act(() => expect(addProject(initial)).toBe(true))
  expect(b.editor.state.mapStyle.layers).toEqual([])
  const reopened = await a.openAdd()
  expect(first.read().style.layers).toEqual([{ id: "cities", type: "circle", source: "places" }])
  const added = first.read()
  added.style.layers[0].id = "detached"
  expect(a.editor.state.mapStyle.layers[0].id).toBe("cities")
  fireEvent.click(reopened.getByRole("button", { name: "Close" }))
  fireEvent.click(a.ui.getByText("Undo edit"))
  await a.openAdd()
  expect(first.read().style.layers).toEqual([])
  expect(first.read().style.sources).toEqual({})
  expect(addProject(initial)).toBe(false)
  act(() => a.editor.onRedo())
  expect(first.read().style.layers[0].id).toBe("cities")
  expect(first.read().style.sources.places.type).toBe("geojson")
  expect(added.commit(added.style)).toBe(false)
  const late = first.read()
  mounts.shift()?.()
  expect(late.commit({ ...late.style, name: "late" })).toBe(false)
  const dialog = await b.openAdd()
  const pending = second.read()
  fireEvent.click(dialog.getByRole("button", { name: "Close" }))
  await b.openAdd()
  expect(addProject(pending)).toBe(false)
  const previousPanel = second.read()
  act(() => b.editor.uiStore.getState().setActiveSideView("icons"))
  act(() => b.editor.uiStore.getState().setActiveSideView("sources"))
  expect(addProject(previousPanel)).toBe(false)
  act(() => expect(addProject(second.read())).toBe(true))
})

it("fits the originating map after a successful pick and ignores obsolete camera requests", async () => {
  let picker!: WorkbenchResourceContext
  const { editor, openAdd } = await mount({
    resources: {
      sources: {
        select: context => {
        picker = context
        return <button>Pick places</button>
      },
      },
    },
  })
  await openAdd()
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
  const { ui, editor, openAdd } = await mount({
    document: {
      async open(_changed, _confirm, _initial, { open }) {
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
    },
    resources: {
      sources: {
        labels: (sources): Record<string, string> => "places" in sources ? { places: "Project sites" } : {},
        select: context => {
        picker = context
        return <button>Browse places</button>
      },
      },
    },
  })
  await openAdd()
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
  const { editor, openAdd } = await mount({
    resources: {
      sources: {
        select: context => {
        picker = context
        return <button disabled={!context.canEdit}>Pick source</button>
      },
      },
    },
  })
  const dialog = await openAdd()
  const before = picker
  const button = dialog.getByText("Pick source")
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
  const { editor, openAdd } = await mount({
    resources: { sources: { select: ctx => { current = ctx; return <span>Pick</span> } } },
  })
  await openAdd()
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
  const a = await mount({
    resources: {
      fonts: {
        labels: async () => ({}),
        select: ctx => {
      context = ctx
      return <span>Project fonts</span>
    },
      },
    },
  })
  const b = await mount()
  a.switchTo("Fonts")
  const dialog = await a.openAdd("Add font")
  dialog.getByText("Project fonts")
  const glyphs = "https://example.test/{fontstack}/{range}.pbf"
  const initial = context
  expect(initial.setFontLabels?.(glyphs, { a: "A" })).toBe(false)
  await act(async () => {
    expect(initial.commit({ ...initial.style, glyphs })).toBe(true)
    expect(initial.setFontLabels?.(glyphs, { a: "A" })).toBe(true)
  })
  expect(a.editor.uiStore.getState().fontNames).toEqual({ a: "A" })
  expect(b.editor.uiStore.getState().fontNames).toEqual({})
  await a.openAdd("Add font")
  const revision = context.revision
  act(() => { context.setFontLabels?.(glyphs, {}) })
  expect(a.editor.uiStore.getState().spec.$root.glyphs?.values).toEqual([])
  expect(context.revision).toBe(revision)
  fireEvent.click(screen.getByRole("button", { name: "Close" }))
  a.switchTo("Icons")
  expect(initial.setFontLabels?.(glyphs, { b: "B" })).toBe(false)
})

it("creates a style locally, applies it in the layer editor and undoes the entire border together", async () => {
  const { ui, editor, switchTo, openAdd } = await mount()
  switchTo("Styles")
  const dialog = await openAdd("Add style")
  expect(dialog.queryByRole("tab", { name: "From project" })).toBeNull()
  expect(dialog.queryByRole("tab", { name: "Add manually" })).toBeNull()
  expect(dialog.getAllByRole("tab")).toHaveLength(4)
  const save = dialog.getByRole("button", { name: "Save" })
  expect(save).toHaveProperty("disabled", true)
  fireEvent.change(dialog.getByRole("textbox", { name: "Style name" }), { target: { value: "Lagoon" } })
  const color = dialog.getByRole("textbox", { name: "Fill color" })
  fireEvent.change(color, { target: { value: "invalid" } })
  expect(color.getAttribute("aria-invalid")).toBe("true")
  expect(color.getAttribute("aria-describedby")).toBe(dialog.getByRole("alert").id)
  expect(save).toHaveProperty("disabled", true)
  fireEvent.change(color, { target: { value: "#123456" } })
  fireEvent.change(dialog.getByRole("textbox", { name: "Border color" }), { target: { value: "red" } })
  fireEvent.click(save)
  const [style] = readPresets(editor.state.mapStyle.metadata)
  expect(style).toMatchObject({ name: "Lagoon", fillColor: "#123456", strokeColor: "red" })
  expect(ui.queryByRole("button", { name: "Save to project" })).toBeNull()
  expect(ui.queryByRole("button", { name: "Save Lagoon to project" })).toBeNull()
  expect(ui.queryByRole("button", { name: "Export library" })).toBeNull()
  const search = ui.getByRole("searchbox", { name: "Search styles" })
  const filter = ui.getByRole("combobox", { name: "Style type" })
  expect(search.compareDocumentPosition(filter) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(filter.classList.contains("w-full")).toBe(true)
  act(() => editor.onStyleChanged({
    ...editor.state.mapStyle, sources: { areas: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
    layers: [{ id: "water", type: "fill", source: "areas" }, { id: "bank", type: "line", source: "areas" }],
  }))
  act(() => editor.onLayerSelect(0))
  fireEvent.click(await ui.findByRole("button", { name: "Choose a style" }))
  fireEvent.click(await screen.findByRole("button", { name: /Lagoon/ }))
  const snapshot = editor.state.mapStyle
  expect(snapshot.layers.map(l => l.id)).toEqual(["water", "mapseek-outline:water", "bank"])
  expect(snapshot.layers[1].paint).toMatchObject({ "line-color": "red", "line-width": 1.5 })
  expect(ui.queryByText("mapseek-outline:water")).toBeNull()
  expect(presetId(snapshot.layers[0])).toBe(style.id)
  act(() => editor.onUndo())
  expect(editor.state.mapStyle.layers.map(l => l.id)).toEqual(["water", "bank"])
  act(() => editor.onRedo())
  expect(editor.state.mapStyle.layers).toEqual(snapshot.layers)
  switchTo("Styles")
  fireEvent.click(await ui.findByRole("button", { name: /^Lagoon/ }))
  const edit = within(await screen.findByRole("dialog", { name: "Edit style" }))
  const width = edit.getByLabelText("Border width")
  fireEvent.change(width, { target: { value: "4.5" } })
  fireEvent.blur(width)
  fireEvent.click(edit.getByRole("button", { name: "Save" }))
  expect(editor.state.mapStyle.layers[1].paint).toMatchObject({ "line-width": 4.5 })
  expect(presetId(editor.state.mapStyle.layers[0])).toBe(style.id)
  act(() => editor.onUndo())
  expect(editor.state.mapStyle.layers).toEqual(snapshot.layers)
  switchTo("Layers")
  fireEvent.click(ui.getByRole("button", { name: "bank" }))
  expect(editor.uiStore.getState().selectedLayerIndex).toBe(2)
  fireEvent.click(ui.getByRole("button", { name: "water" }))
  fireEvent.click(ui.getByRole("button", { name: "Unlink style" }))
  expect(presetId(editor.state.mapStyle.layers[0])).toBeUndefined()
  expect(editor.state.mapStyle.layers[1]).toEqual(snapshot.layers[1])
  act(() => editor.onMoveLayer({ oldIndex: 1, newIndex: 0 }))
  expect(editor.state.mapStyle.layers.map(l => l.id)).toEqual(["bank", "water", "mapseek-outline:water"])
  expect(editor.uiStore.getState().selectedLayerIndex).toBe(1)
  act(() => editor.onLayerVisibilityToggle(1))
  expect(editor.state.mapStyle.layers[2].layout?.visibility).toBe("none")
  act(() => editor.onLayerDestroy(1))
  expect(editor.state.mapStyle.layers.map(l => l.id)).toEqual(["bank"])
}, 20000)

it("accepts project libraries through the current tab and gives the save slot only portable fields", async () => {
  const library = { name: "Water", presets: [
    { name: "Lake", fillColor: "blue", strokeColor: "navy", strokeWidth: 2 },
    { name: "Ocean", fillColor: "aqua", strokeColor: "teal", strokeWidth: 3 },
  ] }
  const exported: StyleLibrary[] = []
  const { editor, switchTo, openAdd, ui } = await mount({
    resources: {
      styles: {
        select: ctx => (
        <button onClick={() => ctx.commit(addStyleLibrary(ctx.style, library))}>Add water styles</button>
      ),
        save: ({ library, close }) => <button onClick={() => { exported.push(library); close() }}>Send</button>,
      },
    },
  })
  switchTo("Styles")
  const dialog = await openAdd("Add style")
  dialog.getByRole("tab", { name: "From project", selected: true })
  fireEvent.click(dialog.getByRole("tab", { name: "Add manually" }))
  dialog.getByRole("textbox", { name: "Style name" })
  fireEvent.click(dialog.getByRole("tab", { name: "From project" }))
  fireEvent.click(dialog.getByText("Add water styles"))
  expect(readPresets(editor.state.mapStyle.metadata)).toHaveLength(2)
  ui.getByText("Water")
  const whole = await openAdd("Save to project")
  fireEvent.click(whole.getByText("Send"))
  expect(exported[0].presets).toEqual(library.presets)
  expect(ui.queryByRole("button", { name: "Export library" })).toBeNull()
  fireEvent.click(ui.getByRole("button", { name: "Save Lake to project" }))
  fireEvent.click(await screen.findByText("Send"))
  expect(exported[1].presets).toEqual(library.presets.slice(0, 1))
  act(() => editor.onUndo())
  expect(readPresets(editor.state.mapStyle.metadata)).toEqual([])
}, 15000)

it("reuses a library in a second workbench through the demo host", async () => {
  const { resources } = createDemoHost()
  const first = await mount({ resources: { styles: { save: resources?.styles?.save } } })
  first.switchTo("Styles")
  await first.ui.findByText("No styles yet.")
  expect(first.ui.queryByRole("button", { name: "Import library" })).toBeNull()
  const local = await first.openAdd("Add style")
  expect(local.queryByRole("button", { name: "Import library" })).toBeNull()
  expect(local.queryByLabelText("Style library JSON")).toBeNull()
  fireEvent.click(local.getByRole("tab", { name: "Line style" }))
  fireEvent.change(local.getByRole("textbox", { name: "Style name" }), { target: { value: "Canal" } })
  fireEvent.click(local.getByRole("button", { name: "Save" }))
  const preset = { name: "Canal", type: "line", strokeColor: "#3881AA", strokeWidth: 3 }
  const share = await first.openAdd("Save to project")
  fireEvent.change(share.getByRole("textbox", { name: "样式库名称" }), { target: { value: "Project water" } })
  fireEvent.click(share.getByRole("button", { name: "保存到样式库" }))
  const second = await mount({ resources: { styles: { select: resources?.styles?.select } } })
  second.switchTo("Styles")
  const project = await second.openAdd("Add style")
  fireEvent.click(project.getByRole("button", { name: "添加Project water" }))
  expect(readPresets(second.editor.state.mapStyle.metadata)).toMatchObject([{ ...preset, library: "Project water" }])
  localStorage.removeItem("mapseek:demo:project-libraries:v1")
}, 15000)

it("edits only one geometry at a time and offers matching styles in the layer picker", async () => {
  const { ui, switchTo, openAdd, editor } = await mount()
  switchTo("Styles")
  const add = await openAdd("Add style")
  fireEvent.change(add.getByRole("textbox", { name: "Style name" }), { target: { value: "Boulevard" } })
  fireEvent.change(add.getByRole("textbox", { name: "Fill color" }), { target: { value: "#345678" } })
  fireEvent.click(add.getByRole("tab", { name: "Line style" }))
  expect(add.queryByText("Fill color")).toBeNull()
  expect(add.queryByText("Border color")).toBeNull()
  fireEvent.change(add.getByRole("textbox", { name: "Line color" }), { target: { value: "#F09E12" } })
  const width = add.getByLabelText("Line width")
  fireEvent.change(width, { target: { value: "3" } })
  fireEvent.blur(width)
  fireEvent.click(add.getByRole("tab", { name: "Area style" }))
  expect(add.getByRole("textbox", { name: "Fill color" })).toHaveProperty("value", "#345678")
  fireEvent.click(add.getByRole("tab", { name: "Line style" }))
  fireEvent.click(add.getByRole("button", { name: "Save" }))
  const [line] = readPresets(editor.state.mapStyle.metadata)
  expect(line).toMatchObject({ type: "line", strokeColor: "#F09E12", strokeWidth: 3 })
  expect(line).not.toHaveProperty("fillColor")
  fireEvent.click(ui.getByRole("button", { name: /^Boulevard/ }))
  const edit = within(await screen.findByRole("dialog", { name: "Edit style" }))
  edit.getByRole("tab", { name: "Line style", selected: true })
  expect(edit.queryByText("Import library")).toBeNull()
  fireEvent.click(edit.getByRole("button", { name: "Cancel" }))
  const area = await openAdd("Add style")
  fireEvent.change(area.getByRole("textbox", { name: "Style name" }), { target: { value: "Meadow" } })
  fireEvent.click(area.getByRole("button", { name: "Save" }))
  fireEvent.click(ui.getByRole("combobox", { name: "Style type" }))
  fireEvent.keyDown(await screen.findByRole("option", { name: "Line style" }), { key: "Enter" })
  expect(ui.queryByText("Meadow")).toBeNull()
  ui.getByText("Boulevard")
  const another = await openAdd("Add style")
  another.getByRole("tab", { name: "Line style", selected: true })
  fireEvent.click(another.getByRole("button", { name: "Cancel" }))
  act(() => editor.onStyleChanged({
    ...editor.state.mapStyle, sources: { geo: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
    layers: [{ id: "road", type: "line", source: "geo" }, { id: "field", type: "fill", source: "geo" }],
  }))
  act(() => editor.onLayerSelect(0))
  fireEvent.click(ui.getByRole("button", { name: "Choose a style" }))
  expect(screen.queryByText("Meadow")).toBeNull()
  fireEvent.click(await screen.findByRole("button", { name: /Boulevard/ }))
  expect(editor.state.mapStyle.layers[0].paint).toMatchObject({ "line-color": "#F09E12", "line-width": 3 })
  act(() => editor.onLayerSelect(1))
  fireEvent.click(ui.getByRole("button", { name: "Choose a style" }))
  expect(screen.queryByText("Boulevard")).toBeNull()
  fireEvent.click(await screen.findByRole("button", { name: /Meadow/ }))
  expect(editor.state.mapStyle.layers[1].paint).toHaveProperty("fill-color")
}, 20000)

it("scopes the library import slot to Add style and keeps the manual form while navigating", async () => {
  let current!: StyleLibraryImportContext
  const library: StyleLibrary = { name: "City", presets: [{ name: "Street", type: "line", strokeColor: "orange", strokeWidth: 3 }] }
  const { switchTo, editor, openAdd } = await mount({
    resources: {
      styles: {
        select: () => <span>Project styles</span>,
        import: context => {
          current = context
          return <button onClick={() => context.commit(library)}>Custom import</button>
        },
      },
    },
  })
  switchTo("Styles")
  const dialog = await openAdd("Add style")
  dialog.getByText("Project styles")
  dialog.getByText("Custom import")
  const first = current
  expect(first.commit({ name: "Invalid", presets: [] })).toBe(false)
  fireEvent.click(dialog.getByRole("tab", { name: "Add manually" }))
  expect(dialog.queryByRole("button", { name: "Import library" })).toBeNull()
  expect(dialog.queryByText("Custom import")).toBeNull()
  fireEvent.change(dialog.getByRole("textbox", { name: "Style name" }), { target: { value: "In progress" } })
  expect(first.commit(library)).toBe(false)
  fireEvent.click(dialog.getByRole("tab", { name: "From project" }))
  const second = current
  fireEvent.click(dialog.getByRole("tab", { name: "Add manually" }))
  dialog.getByDisplayValue("In progress")
  fireEvent.click(dialog.getByRole("tab", { name: "From project" }))
  expect(second.commit(library)).toBe(false)
  fireEvent.click(dialog.getByText("Custom import"))
  expect(readPresets(editor.state.mapStyle.metadata)).toMatchObject(library.presets)
  expect(current.commit(library)).toBe(false)
  act(() => editor.onUndo())
  expect(readPresets(editor.state.mapStyle.metadata)).toEqual([])
}, 15000)

it("offers the standalone import plugin on From project without an import button in the editor", async () => {
  const { switchTo, openAdd, editor } = await mount({
    resources: {
      styles: {
        import: ({ commit }) => (
          <button onClick={() => commit({ name: "City", presets: [
            { name: "Trail", type: "line", strokeColor: "red", strokeWidth: 3 },
          ] })}>Load trail</button>
        ),
      },
    },
  })
  switchTo("Styles")
  const dialog = await openAdd("Add style")
  dialog.getByRole("tab", { name: "From project", selected: true })
  fireEvent.click(dialog.getByRole("tab", { name: "Add manually" }))
  expect(dialog.queryByRole("button", { name: "Import library" })).toBeNull()
  fireEvent.click(dialog.getByRole("tab", { name: "From project" }))
  fireEvent.click(dialog.getByText("Load trail"))
  expect(readPresets(editor.state.mapStyle.metadata)).toMatchObject([{ name: "Trail", type: "line" }])
}, 15000)

it("shows all four editors with collapsed advanced fields and saves the selected visual line and border", async () => {
  const { switchTo, openAdd, editor, ui } = await mount()
  switchTo("Styles")
  const add = await openAdd("Add style")
  const types = within(add.getByRole("tablist", { name: "Style type" }))
  expect(types.getAllByRole("tab")).toHaveLength(4)
  types.getByRole("tab", { name: "Area style", selected: true })
  add.getByText("Basic style")
  expect(add.queryByLabelText("Line offset")).toBeNull()
  for (const name of ["Solid", "Short dash", "Long dash", "Dotted", "Dash-dot", "Double line"]) {
    expect(add.getByRole("button", { name }).querySelector("svg path")).toBeTruthy()
  }
  fireEvent.click(add.getByRole("button", { name: "Dash-dot" }))
  fireEvent.click(add.getByRole("tab", { name: "Point style" }))
  expect(types.getAllByRole("tab", { selected: true })).toHaveLength(1)
  types.getByRole("tab", { name: "Point style", selected: true })
  add.getByLabelText("Circle radius")
  fireEvent.click(add.getByRole("button", { name: "Advanced style" }))
  add.getByLabelText("Horizontal offset")
  add.getByLabelText("Vertical offset")
  expect(add.queryByText("Dash-dot")).toBeNull()
  fireEvent.click(add.getByRole("tab", { name: "Text style" }))
  add.getByLabelText("Text size")
  expect(add.queryByText("Border width")).toBeNull()
  fireEvent.click(add.getByRole("button", { name: "Advanced style" }))
  add.getByLabelText("Text letter spacing")
  fireEvent.click(add.getByRole("tab", { name: "Area style" }))
  add.getByRole("button", { name: "Dash-dot", pressed: true })
  fireEvent.click(add.getByRole("button", { name: "Advanced style" }))
  add.getByLabelText("Line offset")
  expect(add.queryByText("Scale width from zoom 10 to 18")).toBeNull()
  fireEvent.change(add.getByRole("textbox", { name: "Style name" }), { target: { value: "Reserve" } })
  fireEvent.click(add.getByRole("button", { name: "Save" }))
  expect(readPresets(editor.state.mapStyle.metadata)[0]).toMatchObject({ type: "fill", lineStyle: "dash-dot" })
  const line = await openAdd("Add style")
  fireEvent.click(line.getByRole("tab", { name: "Line style" }))
  fireEvent.change(line.getByRole("textbox", { name: "Style name" }), { target: { value: "Cycle path" } })
  fireEvent.click(line.getByRole("button", { name: "Custom dash" }))
  const dash = line.getByRole("textbox", { name: "Custom dash" })
  fireEvent.change(dash, { target: { value: "3, 1, 2" } })
  const save = line.getByRole("button", { name: "Save" })
  expect(save).toHaveProperty("disabled", true)
  fireEvent.change(dash, { target: { value: "4, 1, 2, 1" } })
  fireEvent.click(line.getByRole("button", { name: "Advanced style" }))
  expect(line.queryByText("Scale width from zoom 10 to 18")).toBeNull()
  const offset = line.getByLabelText("Line offset")
  fireEvent.change(offset, { target: { value: "3" } })
  fireEvent.blur(offset)
  fireEvent.click(save)
  expect(readPresets(editor.state.mapStyle.metadata)[1]).toMatchObject({ type: "line", lineStyle: "custom", dashArray: [4, 1, 2, 1], offset: 3 })
  ui.getByText("Cycle path")
}, 25000)

it("imports all four kinds from the host, filters label and point layers, and exports the same portable styles", async () => {
  const { resources } = createDemoHost()
  const exports: StyleLibrary[] = []
  const { switchTo, openAdd, editor, ui } = await mount({
    resources: {
      styles: {
        select: resources?.styles?.select,
        save: ({ library, close }) => <button onClick={() => { exports.push(library); close() }}>Save all</button>,
      },
    },
  })
  switchTo("Styles")
  const project = await openAdd("Add style")
  fireEvent.click(project.getByRole("button", { name: "添加滨江街区配色" }))
  const entries = readPresets(editor.state.mapStyle.metadata)
  expect(new Set(entries.map(s => s.type))).toEqual(new Set(["point", "line", "fill", "text"]))
  const share = await openAdd("Save to project")
  fireEvent.click(share.getByText("Save all"))
  expect(exports[0].presets).toEqual(entries.map(({ id: _id, library: _library, ...item }) => item))
  act(() => editor.onStyleChanged({
    ...editor.state.mapStyle,
    sources: { places: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
    layers: [
      { id: "tram-stop", type: "circle", source: "places" },
      { id: "city", type: "symbol", source: "places", layout: { "text-field": "{name}", "icon-image": "station" } },
      { id: "marker", type: "symbol", source: "places", layout: { "icon-image": "station" } },
    ],
  }))
  act(() => editor.onLayerSelect(0))
  fireEvent.click(ui.getByRole("button", { name: "Choose a style" }))
  expect(screen.queryByText("公园绿地")).toBeNull()
  fireEvent.click(await screen.findByRole("button", { name: /电车站点/ }))
  expect(editor.state.mapStyle.layers[0].paint).toMatchObject({ "circle-radius": 6, "circle-stroke-width": 2.5 })
  act(() => editor.onLayerSelect(1))
  fireEvent.click(ui.getByRole("button", { name: "Choose a style" }))
  expect(screen.queryByText("河流")).toBeNull()
  fireEvent.click(await screen.findByRole("button", { name: /街区名称/ }))
  expect(editor.state.mapStyle.layers[1].layout).toMatchObject({ "text-size": 17, "text-field": "{name}", "icon-image": "station" })
  act(() => editor.onLayerSelect(2))
  expect(ui.queryByRole("button", { name: "Choose a style" })).toBeNull()
}, 25000)

it("preserves a partial project style on rename and keeps line effects together across selection and undo", async () => {
  const { ui, switchTo, editor } = await mount()
  const library: StyleLibrary = { name: "Routes", presets: [
    { name: "Express", type: "line", strokeColor: "red", strokeWidth: 2, widthAtZoom18: 4, lineStyle: "double", centerColor: "white", arrowSpacing: 90 },
    { name: "Slope", type: "line", strokeColor: "blue", strokeWidth: 4, gradientColor: "green" },
  ] }
  act(() => editor.onStyleChanged(addStyleLibrary({
    ...editor.state.mapStyle,
    sources: {
      geo: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      tiles: { type: "vector", url: "https://example.org/tiles.json" },
    },
    layers: [
      { id: "tracks", type: "line", source: "tiles", "source-layer": "trains", paint: { "line-opacity": 0.6 } },
      { id: "climb", type: "line", source: "geo" },
    ],
  }, library)))
  switchTo("Styles")
  fireEvent.click(ui.getByRole("button", { name: /^Express/ }))
  const edit = within(await screen.findByRole("dialog", { name: "Edit style" }))
  fireEvent.change(edit.getByRole("textbox", { name: "Style name" }), { target: { value: "Train" } })
  fireEvent.click(edit.getByRole("button", { name: "Save" }))
  expect(parseStyleLibrary({ name: "Routes", presets: readPresets(editor.state.mapStyle.metadata) })?.presets[0])
    .toEqual({ ...library.presets[0], name: "Train" })
  act(() => editor.onLayerSelect(0))
  fireEvent.click(ui.getByRole("button", { name: "Choose a style" }))
  expect(screen.queryByText("Slope")).toBeNull()
  fireEvent.click(await screen.findByRole("button", { name: /Train/ }))
  const snapshot = editor.state.mapStyle
  expect(snapshot.layers.map(layer => layer.type)).toEqual(["line", "line", "symbol", "line"])
  expect(snapshot.layers[0].paint).toHaveProperty("line-opacity", 0.6)
  act(() => editor.onLayerSelect(2))
  expect(editor.uiStore.getState().selectedLayerIndex).toBe(0)
  act(() => editor.onUndo())
  expect(editor.state.mapStyle.layers.map(layer => layer.id)).toEqual(["tracks", "climb"])
  act(() => editor.onRedo())
  expect(editor.state.mapStyle.layers).toEqual(snapshot.layers)
  act(() => editor.onLayerSelect(3))
  fireEvent.click(ui.getByRole("button", { name: "Choose a style" }))
  fireEvent.click(await screen.findByRole("button", { name: /Slope/ }))
  expect(editor.state.mapStyle.sources.geo).toHaveProperty("lineMetrics", true)
  expect(editor.state.mapStyle.layers[3].paint).toHaveProperty("line-gradient")
}, 20000)

it("uses the layer controls for opacity, caps, joins and paired dash editing", async () => {
  const { openAdd, switchTo, editor } = await mount()
  switchTo("Styles")
  const dialog = await openAdd("Add style")
  fireEvent.click(dialog.getByRole("tab", { name: "Line style" }))
  const name = dialog.getByRole("textbox", { name: "Style name" })
  fireEvent.change(name, { target: { value: "Route" } })
  const slider = dialog.getByRole("slider", { hidden: true })
  fireEvent.keyDown(slider, { key: "ArrowLeft" })
  fireEvent.keyUp(slider, { key: "ArrowLeft" })
  expect(dialog.getByRole<HTMLInputElement>("textbox", { name: "Line opacity" }).value).toBe("99")
  const basic = dialog.getByRole("button", { name: "Basic style" })
  expect(basic.getAttribute("aria-expanded")).toBe("true")
  fireEvent.click(basic)
  expect(basic.getAttribute("aria-expanded")).toBe("false")
  fireEvent.click(basic)
  expect(dialog.getByRole<HTMLInputElement>("textbox", { name: "Line opacity" }).value).toBe("99")
  const advanced = dialog.getByRole("button", { name: "Advanced style" })
  expect(advanced.getAttribute("aria-expanded")).toBe("false")
  fireEvent.click(advanced)
  fireEvent.click(dialog.getByRole("radio", { name: "Square cap" }))
  fireEvent.click(dialog.getByRole("radio", { name: "Bevel join" }))
  fireEvent.click(dialog.getByRole("button", { name: "Dotted" }))
  expect(dialog.getByRole("radio", { name: "Round cap", checked: true }).matches(":disabled")).toBe(true)
  fireEvent.click(dialog.getByRole("button", { name: "Custom dash" }))
  dialog.getByRole("radio", { name: "Square cap", checked: true })
  fireEvent.click(dialog.getByRole("button", { name: "Add dash pair" }))
  const input = dialog.getByRole<HTMLInputElement>("textbox", { name: "Dash length 3" })
  fireEvent.change(input, { target: { value: "3" } })
  fireEvent.blur(input)
  fireEvent.click(dialog.getByRole("button", { name: "Remove dash pair 2" }))
  const raw = dialog.getByRole<HTMLInputElement>("textbox", { name: "Custom dash" })
  expect(raw.value).toBe("4, 2, 3, 2")
  fireEvent.change(raw, { target: { value: "0,0" } })
  expect(raw.getAttribute("aria-invalid")).toBe("true")
  expect(raw.getAttribute("aria-describedby")).toBe(dialog.getByRole("alert").id)
  fireEvent.change(raw, { target: { value: "4，2，3，1" } })
  expect(dialog.getByRole<HTMLInputElement>("textbox", { name: "Gap length 2" }).value).toBe("1")
  fireEvent.click(dialog.getByRole("button", { name: "Save" }))
  expect(readPresets(editor.state.mapStyle.metadata)[0]).toMatchObject({
    type: "line", strokeOpacity: 0.99, lineStyle: "custom", lineCap: "square", lineJoin: "bevel", dashArray: [4, 2, 3, 1],
  })
}, 20000)
