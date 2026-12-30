import { parseImportedStyle } from "../lib/style"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { readFolders } from "../lib/layer-folders"
import { isValidElement } from "react"

const { mapMaplibreGlMock } = vi.hoisted(() => ({
  mapMaplibreGlMock: vi.fn(() => null),
}))

vi.mock("./MapMaplibreGl", () => ({
  default: mapMaplibreGlMock,
}))

vi.mock("maplibre-gl", () => ({}))

vi.mock("./CodeEditor", () => ({
  default: () => null,
}))

vi.mock("./LayerList", () => ({
  default: () => null,
}))

vi.mock("./LayerEditor", () => ({
  default: () => null,
}))

vi.mock("./SourcesPanel", () => ({
  default: () => null,
}))

vi.mock("./GlobalStatePanel", () => ({
  default: () => null,
}))

vi.mock("./AppIconRail", () => ({
  default: () => null,
}))

vi.mock("./modals/ModalExport", () => ({
  default: () => null,
}))

vi.mock("./modals/ModalSources", () => ({
  default: () => null,
}))

vi.mock("./modals/ModalOpen", () => ({
  default: () => null,
}))

vi.mock("./modals/ModalShortcuts", () => ({
  default: () => null,
}))

vi.mock("./modals/ModalDebug", () => ({
  default: () => null,
}))

import type { StyleStorage } from "../lib/store/style-store-factory"
import { App } from "./App"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

describe("App toolbar wiring", () => {
  beforeEach(() => {
    mapMaplibreGlMock.mockClear()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)

    Object.defineProperty(globalThis, "window", {
      value: {
        location: {
          href: "http://localhost:8888/",
          origin: "http://localhost:8888",
          protocol: "http:",
          assign: vi.fn(),
        },
        confirm: vi.fn(() => true),
        history: {
          back: vi.fn(),
          replaceState: vi.fn(),
        },
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
      writable: true,
      configurable: true,
    })

    Object.defineProperty(globalThis, "history", {
      value: globalThis.window.history,
      writable: true,
      configurable: true,
    })

    Object.defineProperty(globalThis, "document", {
      value: {
        title: "Style Editor",
        body: {
          addEventListener: vi.fn(),
          focus: vi.fn(),
        },
        querySelector: vi.fn(),
      },
      writable: true,
      configurable: true,
    })
  })

  it("stops offering names from a previous font or icon source as soon as its URL changes", async () => {
    const app = new App({ confirm: async () => true })
    const { spec } = useEditorUiStore.getState()
    useEditorUiStore.getState().setSpec({
      ...spec,
      $root: {
        ...spec.$root,
        glyphs: { ...spec.$root.glyphs, values: ["Old Font"] },
        sprite: { ...spec.$root.sprite, values: ["old-pin"] },
      },
    })
    const fonts = app.updateFonts("")
    const icons = app.updateIcons(undefined)
    const { $root } = useEditorUiStore.getState().spec
    expect($root.glyphs?.values).toEqual([])
    expect($root.sprite?.values).toEqual([])
    await Promise.all([fonts, icons])
  })

  it("shares map tool edits, manual edits and undo; refuses stale revisions without saving", async () => {
    const app = new App({ confirm: async () => true })
    // Exercise the real change pipeline without mounting the map renderer.
    app.setState = ((patch: object, done?: () => void) => {
      app.state = { ...app.state, ...patch }
      done?.()
    }) as typeof app.setState
    vi.spyOn(app, "saveStyle").mockImplementation(() => {})
    vi.spyOn(app, "scheduleFetchSources").mockImplementation(() => {})
    vi.spyOn(app, "scheduleSetStateInUrl").mockImplementation(() => {})
    vi.spyOn(app, "setStateInUrl").mockImplementation(() => {})
    app.state = { ...app.state, mapTool: "pick", loaded: true }
    const initial = {
      id: "draft",
      version: 8 as const,
      sources: {},
      layers: [
        { id: "background", type: "background" as const, paint: { "background-color": "#ffffff" } },
      ],
    }
    app.onStyleChanged(initial)
    const revision = app.draftRevision
    const args = {
      expectedRevision: revision,
      intentSummary: "Dark background",
      transaction: {
        operations: [
          {
            op: "setLayerProperties",
            layerId: "background",
            paint: { "background-color": "#111111" },
          },
        ],
      },
    }
    await Promise.all([
      app.applyCartography(args),
      expect(app.applyCartography(args)).rejects.toThrow("AI_REVISION_CONFLICT"),
    ])
    expect(app.state.mapStyle.layers[0].paint).toMatchObject({ "background-color": "#111111" })
    await expect(app.applyCartography(args)).rejects.toThrow("AI_REVISION_CONFLICT")
    app.setSideView("layers")
    expect(app.state.mapTool).toBeNull()
    expect(app.state.mapStyle.layers[0].paint).toMatchObject({ "background-color": "#111111" })
    useEditorUiStore.getState().setInfos([])
    app.onUndo()
    expect(useEditorUiStore.getState().infos).toEqual([])
    expect(app.state.mapStyle.layers[0].paint).toMatchObject({ "background-color": "#ffffff" })
    app.onRedo()
    expect(useEditorUiStore.getState().infos).toEqual([])
    expect(app.state.mapStyle.layers[0].paint).toMatchObject({ "background-color": "#111111" })
    app.setState({ mapTool: "history", historyPreview: initial })
    const currentRevision = app.draftRevision
    await app.handleSaveStyle()
    app.onUndo()
    app.onStyleChanged({ ...initial, name: "hidden mutation" })
    expect(app.draftRevision).toBe(currentRevision)
    await expect(app.replaceCartography(initial, currentRevision)).rejects.toThrow(
      "AI_EDITOR_NOT_READY",
    )
    await app.replaceCartography(initial, currentRevision, true)
    expect(app.state.historyPreview).toBeUndefined()
    expect(app.state.mapStyle.layers[0].paint).toMatchObject({ "background-color": "#ffffff" })
    app.onUndo()
    expect(app.state.mapStyle.layers[0].paint).toMatchObject({ "background-color": "#111111" })
  })

  it("opens each tool directly and clears previews when switching or closing", () => {
    const app = new App({ confirm: async () => true })
    app.setState = ((patch: object) => {
      app.state = { ...app.state, ...patch }
    }) as typeof app.setState
    vi.spyOn(app, "setStateInUrl").mockImplementation(() => {})
    const select = app.render().props.toolbar.props.children.props.children[0].props.onValueChange
    select(["history"])
    expect(app.render().props.toolPanel.props["aria-label"]).toBe("Version history panel")
    app.setState({historyPreview:app.state.mapStyle})
    select(["notes"])
    expect(app.state.historyPreview).toBeUndefined()
    expect(app.render().props.toolPanel.props["aria-label"]).toBe("Note history panel")
    select([])
    expect(app.render().props.toolPanel).toBeUndefined()
  })

  it("exposes property inspection in manual mode and keeps map tool picking exclusive", () => {
    const app = new App({ confirm: async () => true })
    app.setState = ((patch: object) => {
      app.state = { ...app.state, ...patch }
    }) as typeof app.setState
    vi.spyOn(app, "setStateInUrl").mockImplementation(() => {})
    const controls = () => app.render().props.toolbar.props.children.props.children
    const inspect = () =>
      controls()
        .map((child: { props?: { children?: unknown; ["aria-label"]?: string } }) =>
          child?.props?.["aria-label"] === "Inspect properties" ? child : child?.props?.children,
        )
        .find(
          (child: { props?: Record<string, unknown> }) =>
            child?.props?.["aria-label"] === "Inspect properties",
        )
    expect(inspect().props["aria-pressed"]).toBe(false)
    inspect().props.onClick()
    expect(useEditorUiStore.getState().mapState).toBe("inspect")
    expect(inspect().props["aria-pressed"]).toBe(true)
    inspect().props.onClick()
    expect(useEditorUiStore.getState().mapState).toBe("map")
    inspect().props.onClick()
    controls()[0].props.onValueChange(["pick"])
    expect(useEditorUiStore.getState().mapState).toBe("map")
    expect(inspect().props["aria-pressed"]).toBe(false)
    const inspectShortcut = app.getKeyboardShortcuts().find((shortcut) => shortcut.key === "i")
    expect(inspectShortcut).toBeDefined()
    inspectShortcut?.handler()
    expect(app.state.mapTool).toBeNull()
    expect(useEditorUiStore.getState().mapState).toBe("inspect")
  })

  it("accepts inspection shortcuts from the map canvas while leaving text entry and modified keys alone", () => {
    const app = new App({ confirm: async () => true })
    vi.spyOn(app, "setStateInUrl").mockImplementation(() => {})
    const canvas = { closest: vi.fn(() => null) }
    app.mapInstance = { getCanvas: () => canvas } as unknown as typeof app.mapInstance
    Object.defineProperty(document, "activeElement", { value: canvas, configurable: true })
    const send = (extra: object = {}) =>
      app.handleShortcutKeyUp({ key: "i", target: canvas, ...extra } as unknown as KeyboardEvent)
    send()
    expect(useEditorUiStore.getState().mapState).toBe("inspect")
    send({ key: "I" })
    expect(useEditorUiStore.getState().mapState).toBe("map")
    for (const extra of [
      { ctrlKey: true },
      { metaKey: true },
      { altKey: true },
      { isComposing: true },
      { defaultPrevented: true },
    ]) {
      send(extra)
      expect(useEditorUiStore.getState().mapState).toBe("map")
    }
    const input = { closest: vi.fn(() => ({})) }
    send({ target: input })
    expect(input.closest).toHaveBeenCalledWith(expect.stringContaining("contenteditable"))
    expect(useEditorUiStore.getState().mapState).toBe("map")
  })

  it("opens the style JSON export dialog and passes host toolbar actions from the toolbar", () => {
    const publish = <button type="button">Publish</button>
    const more = [{ id: "share", label: "Share", onSelect: vi.fn() }]
    const app = new App({
      confirm: async () => true,
      host: {
        createStore: vi.fn(),
        save: vi.fn(),
        toolbarActions: {
          primary: () => publish,
          more: () => more,
        },
      },
    })
    app.state = { ...app.state, loaded: true }
    const layout = app.render()
    expect(isValidElement(layout)).toBe(true)
    const toolbar = layout.props.toolbar
    expect(toolbar.props.primaryAction).toBe(publish)
    expect(toolbar.props.moreActions).toBe(more)
    expect(app.uiStore.getState().isOpen.export).toBe(false)
    toolbar.props.onExportJson()
    expect(app.uiStore.getState().isOpen.export).toBe(true)
  })

  it("passes projection state to the MapLibre renderer and writes shortcut changes to style JSON", () => {
    const app = new App({ confirm: async () => true })
    const onStyleChanged = vi.spyOn(app, "onStyleChanged").mockImplementation(() => undefined)

    app.state = {
      ...app.state,
      mapStyle: {
        id: "projection-test",
        version: 8,
        name: "projection test",
        sources: {},
        layers: [],
        projection: { type: "mercator" },
      },
      saveStatus: "idle",
      saveTime: "",
    }

    const containerElement = app.mapRenderer()

    expect(isValidElement(containerElement)).toBe(true)
    const mapElement = (
      containerElement as unknown as {
        props: { children: { props: unknown }[] }
      }
    ).props.children[0]
    expect(isValidElement(mapElement)).toBe(true)
    const props = (mapElement as { props: unknown }).props as {
      projectionType?: string
      onProjectionChange: (projectionType: "globe" | "mercator") => void
    }
    expect(props.projectionType).toBe("mercator")

    props.onProjectionChange("globe")

    expect(onStyleChanged).toHaveBeenCalledWith({
      id: "projection-test",
      version: 8,
      name: "projection test",
      sources: {},
      layers: [],
      projection: { type: "globe" },
    })
  })
  it("takes the current view as one style edit, preserving the map content", () => {
    const app = new App({ confirm: async () => true })
    const change = vi.spyOn(app, "onStyleChanged").mockImplementation(() => {})
    app.mapInstance = {
      getCenter: () => ({ lng: 120, lat: 30 }),
      getZoom: () => 12.5,
      getBearing: () => -15,
      getPitch: () => 30,
    } as unknown as NonNullable<typeof app.mapInstance>

    app.applyCurrentView()
    expect(change).toHaveBeenCalledExactlyOnceWith({
      ...app.state.mapStyle, center: [120, 30], zoom: 12.5, bearing: -15, pitch: 30,
    })
  })

  it("keeps the saved camera in map tool edits and undo, including after a failed save", async () => {
    const app = new App({ confirm: async () => true })
    app.setState = ((patch: object, done?: () => void) => {
      app.state = { ...app.state, ...patch }
      done?.()
    }) as typeof app.setState
    vi.spyOn(app, "saveStyle").mockImplementation(() => {})
    vi.spyOn(app, "scheduleFetchSources").mockImplementation(() => {})
    vi.spyOn(app, "scheduleSetStateInUrl").mockImplementation(() => {})
    vi.spyOn(app, "setStateInUrl").mockImplementation(() => {})
    app.state = { ...app.state, loaded: true, mapTool: "pick" }
    app.onStyleChanged({
      id: "camera",
      version: 8,
      name: "Map",
      sources: {},
      center: [0, 0],
      zoom: 1,
      bearing: 0,
      pitch: 0,
      layers: [{ id: "background", type: "background", paint: { "background-color": "#ffffff" } }],
    })
    let longitude = 120
    app.mapInstance = {
      getCenter: () => ({ lng: longitude, lat: 30 }),
      getZoom: () => 12,
      getBearing: () => 25,
      getPitch: () => 40,
    } as unknown as NonNullable<typeof app.mapInstance>
    const save = vi.fn()
    app.styleStore = { save } as unknown as StyleStorage
    await app.handleSaveStyle()
    const camera = { center: [120, 30], zoom: 12, bearing: 25, pitch: 40 }
    expect(app.getDesignSnapshot().style).toMatchObject(camera)
    expect(app.hasUnsavedChanges()).toBe(false)
    const revision = app.draftRevision
    await app.handleSaveStyle()
    expect(app.draftRevision).toBe(revision)
    await app.applyCartography({
      expectedRevision: revision,
      intentSummary: "Change color only",
      transaction: {
        operations: [
          {
            op: "setLayerProperties",
            layerId: "background",
            paint: { "background-color": "#111111" },
          },
        ],
      },
    })
    expect(app.state.mapStyle).toMatchObject(camera)
    app.onUndo()
    expect(app.state.mapStyle).toMatchObject(camera)
    expect(app.state.mapStyle.layers[0].paint).toMatchObject({ "background-color": "#ffffff" })
    longitude = 121
    save.mockImplementationOnce(() => {
      throw new Error("Storage is full")
    })
    await app.handleSaveStyle()
    expect(app.getDesignSnapshot().style.center).toEqual([121, 30])
    expect(app.hasUnsavedChanges()).toBe(true)
  })

  it("rejects invalid styles before saving to local storage", async () => {
    const app = new App({ confirm: async () => true })
    const save = vi.fn()
    app.styleStore = { save } as unknown as StyleStorage
    app.state = {
      ...app.state,
      mapStyle: {
        id: "invalid",
        version: 8,
        name: "A",
        sources: {},
        layers: [{ id: "bad", type: "line", source: "missing" }],
      },
    }
    app.setState = ((patch: object) => {
      app.state = { ...app.state, ...patch }
    }) as typeof app.setState
    await app.handleSaveStyle()
    expect(save).not.toHaveBeenCalled()
    expect(useEditorUiStore.getState().infos.join()).toContain("missing")
    expect(app.state.saveStatus).toBe("error")
  })
})

describe("layer editing and persistence", () => {
  function editor() {
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
    const app = new App({ confirm: async () => true })
    app.setState = ((patch: object, done?: () => void) => {
      app.state = { ...app.state, ...patch }
      done?.()
    }) as typeof app.setState
    vi.spyOn(app, "scheduleFetchSources").mockImplementation(() => {})
    vi.spyOn(app, "scheduleSetStateInUrl").mockImplementation(() => {})
    vi.spyOn(app, "setStateInUrl").mockImplementation(() => {})
    vi.spyOn(app, "saveStyle").mockImplementation(() => {})
    vi.spyOn(app, "getInitialStateFromUrl").mockImplementation(() => {})
    app.onStyleChanged({
      version: 8,
      id: "neighborhood",
      sources: {},
      layers: ["a", "b", "c"].map((id) => ({ id, type: "background" as const })),
    }, { initialLoad: true, save: false })
    app.onLayerSelect(1)
    return app
  }

  it("keeps the edit target across sibling changes, rename, undo and redo", () => {
    const app = editor()
    const selected = () => {
      const i = useEditorUiStore.getState().selectedLayerIndex
      return i === null ? null : app.state.mapStyle.layers[i]?.id
    }
    app.onLayerDestroy(0)
    expect(selected()).toBe("b")
    app.onUndo()
    app.onMoveLayer({ oldIndex: 0, newIndex: 2 })
    expect(selected()).toBe("b")
    app.onMoveLayer({ oldIndex: 0, newIndex: 1 })
    app.onUndo()
    expect(selected()).toBe("b")
    app.onRedo()
    app.onLayerIdChange(1, "b", "renamed")
    expect(selected()).toBe("renamed")
    app.onUndo()
    expect(selected()).toBe("b")
    app.onRedo()
    expect(selected()).toBe("renamed")
    app.onLayerCopy(0)
    expect(selected()).toBe("renamed")
    const i = useEditorUiStore.getState().selectedLayerIndex ?? -1
    app.onLayerChanged(i, { id: "renamed", type: "background", paint: { "background-color": "red" } })
    expect(app.state.mapStyle.layers.filter(l => l.paint).map(l => l.id)).toEqual(["renamed"])
    app.onLayerDestroy(i)
    expect(selected()).toBeNull()
  })

  it("previews a picked layer independently of the sidebar and discards cancelled or stale edits", () => {
    const app = editor()
    const before = app.state.mapStyle
    const revision = app.draftRevision
    const layer = { id: "a", type: "background" as const, paint: { "background-opacity": 0.3 } }
    app.setMapTool("pick")
    app.onPickPreview(revision, layer)
    expect(app.mapRenderer().props.children[0].props.mapStyle.layers[0]).toEqual(layer)
    expect(app.state.mapStyle).toBe(before)
    expect(app.draftRevision).toBe(revision)
    expect(app.saveStyle).not.toHaveBeenCalled()
    app.onPickPreview(revision)
    expect(app.mapRenderer().props.children[0].props.mapStyle).toBe(before)
    app.onPickPreview(revision - 1, layer)
    expect(app.state.layerPreview).toBeUndefined()
    app.onPickPreview(revision, layer)
    app.setMapTool("notes")
    app.onPickPreview(revision, layer)
    expect(app.state.layerPreview).toBeUndefined()
  })

  it("keeps preview changes out of the document and undo stack until commit", () => {
    const app = editor()
    const before = app.state.mapStyle
    const revision = app.draftRevision
    const layer = (opacity: number) => ({
      id: "b", type: "background" as const, paint: { "background-opacity": opacity },
    })
    const committedProps = app.render().props.layerEditor.props
    for (const opacity of [0.2, 0.8]) {
      app.onLayerPreview(1, layer(opacity))
      const previewProps = app.render().props.layerEditor.props
      for (const key of Object.keys(committedProps)) {
        expect(previewProps[key], key).toBe(committedProps[key])
      }
    }
    expect(app.mapRenderer().props.children[0].props.mapStyle.layers[1]).toEqual(layer(0.8))
    expect(app.state.mapStyle).toBe(before)
    expect(app.draftRevision).toBe(revision)
    expect(app.saveStyle).not.toHaveBeenCalled()
    app.onLayerChanged(1, layer(0.8))
    expect(app.draftRevision).toBe(revision + 1)
    expect(app.saveStyle).toHaveBeenCalledTimes(1)
    app.onUndo()
    expect(app.state.mapStyle.layers).toEqual(before.layers)
    app.onRedo()
    expect(app.state.mapStyle.layers[1]).toEqual(layer(0.8))
    app.onLayerPreview(1, layer(0.3))
    app.onLayerSelect(2)
    app.onLayerPreview(1, layer(0.5))
    expect(app.mapRenderer().props.children[0].props.mapStyle).toBe(app.state.mapStyle)
    for (const view of ["sources", "fonts", "icons", "styles", "settings", "codeEditor"] as const) {
      app.onLayerSelect(1)
      app.onLayerPreview(1, layer(0.3))
      app.setSideView(view)
      expect(useEditorUiStore.getState()).toMatchObject({
        activeSideView: view,
        selectedLayerIndex: null,
        selectedLayerOriginalId: undefined,
      })
      app.setSideView("layers")
      expect(useEditorUiStore.getState().selectedLayerIndex).toBeNull()
      expect(app.mapRenderer().props.children[0].props.mapStyle).toBe(app.state.mapStyle)
    }
  })

  it("does not acknowledge an older save as the latest edit", async () => {
    const app = editor()
    const current = app.state.mapStyle
    let resolve!: (style: typeof current) => void
    const write = new Promise<typeof current>(done => { resolve = done })
    app.styleStore = { getLatestStyle: async () => current, save: () => write }
    const saving = app.handleSaveStyle()
    expect(app.state.saveStatus).toBe("saving")
    app.handleStyleNameChange("More recent")
    resolve(current)
    await saving
    expect(app.state.saveStatus).toBe("idle")
    expect(app.hasUnsavedChanges()).toBe(true)
    app.styleStore.save = async () => { throw new Error("HTTP 500") }
    await app.handleSaveStyle()
    expect(app.state.saveStatus).toBe("error")
    expect(app.hasUnsavedChanges()).toBe(true)
    expect(useEditorUiStore.getState().infos.join(" ")).toContain("HTTP 500")
  })

  it("retries the interrupted draft and clears only the matching save warning on success", async () => {
    const app = editor()
    vi.mocked(app.saveStyle).mockRestore()
    const save = vi.fn((style: typeof app.state.mapStyle) => Promise.resolve(style))
      .mockRejectedValueOnce(new Error("offline"))
    app.styleStore = { getLatestStyle: async () => app.state.mapStyle, save }
    app.handleStyleNameChange("edited")
    await app.handleSaveStyle()
    expect(app.state.saveStatus).toBe("error")
    expect(app.pendingDraft?.name).toBe("edited")
    expect(useEditorUiStore.getState().infos.join()).toContain("offline")
    await app.flushPendingDraft()
    expect(save).toHaveBeenCalledTimes(2)
    await app.handleSaveStyle()
    expect(app.state.saveStatus).toBe("success")
    expect(useEditorUiStore.getState().infos).toEqual([])
    useEditorUiStore.getState().setInfos(["Unrelated import error"])
    await app.handleSaveStyle()
    expect(useEditorUiStore.getState().infos).toEqual(["Unrelated import error"])
  })

  it("disregards a late draft failure after the explicit save succeeds", async () => {
    const app = editor()
    let reject!: (error: Error) => void
    const draft = new Promise<typeof app.state.mapStyle>((_, fail) => { reject = fail })
    app.styleStore = {
      getLatestStyle: async () => app.state.mapStyle,
      save: vi.fn((style: typeof app.state.mapStyle) => Promise.resolve(style)).mockReturnValueOnce(draft),
    }
    app.pendingDraft = app.state.mapStyle
    const flushing = app.flushPendingDraft()
    await app.handleSaveStyle()
    reject(new Error("stale failure"))
    await flushing
    expect(app.state.saveStatus).toBe("success")
    expect(useEditorUiStore.getState().infos).toEqual([])
  })

  it("rejects ambiguous IDs before updating the draft or its folders", () => {
    const app = editor()
    app.onLayersChange(app.state.mapStyle.layers, [{ name: "G", ids: ["b"], position: 1 }])
    const previous = app.state.mapStyle
    expect(() => parseImportedStyle({ ...previous, layers: [previous.layers[0], previous.layers[0]] })).toThrow(/unique/)
    app.onLayerIdChange(2, "c", "b")
    app.onLayerIdChange(2, "c", " ")
    app.onLayerChanged(2, { ...previous.layers[2], id: "b" })
    expect(app.state.mapStyle).toBe(previous)
    app.onLayerIdChange(2, "c", "bc")
    expect(readFolders(app.state.mapStyle.metadata)[0].ids).toEqual(["b"])
    app.onLayerDestroy(1)
    expect(useEditorUiStore.getState().selectedLayerIndex).toBeNull()
    expect(app.state.mapStyle.layers.map(layer => layer.id)).toEqual(["a", "bc"])
  })

  it("clamps moves to either end without mutating previous layer order or recording no-ops", () => {
    const app = editor()
    const original = app.state.mapStyle.layers
    const ids = () => app.state.mapStyle.layers.map(layer => layer.id)
    app.onMoveLayer({ oldIndex: -1, newIndex: 9 })
    expect(ids()).toEqual(["b", "c", "a"])
    expect(original.map(layer => layer.id)).toEqual(["a", "b", "c"])
    app.onMoveLayer({ oldIndex: 9, newIndex: -1 })
    expect(ids()).toEqual(["a", "b", "c"])
    const revision = app.draftRevision
    app.onMoveLayer({ oldIndex: 2, newIndex: 9 })
    app.onMoveLayer({ oldIndex: Number.NaN, newIndex: 1 })
    expect(app.draftRevision).toBe(revision)
    app.onUndo()
    expect(ids()).toEqual(["b", "c", "a"])
  })

  it("preserves unrelated paint order when moving from the menu and undoing", () => {
    const app = editor()
    const initial = ["a", "x", "b", "c", "d"]
    app.onLayersChange(initial.map(id => ({ id, type: "background" })), [
      { name: "G", ids: ["a", "b"], position: 1 },
    ])
    const ids = () => app.state.mapStyle.layers.map(layer => layer.id)
    app.onMoveLayer({ oldIndex: 3, newIndex: 4 })
    expect(ids()).toEqual(["a", "x", "b", "d", "c"])
    app.onUndo()
    expect(ids()).toEqual(initial)
  })

  it("tracks folder members through layer edits, moves and undo", () => {
    const app = editor()
    const members = () => readFolders(app.state.mapStyle.metadata)[0].ids
    app.onLayersChange(app.state.mapStyle.layers, [{ name: "道路", ids: ["b", "c"], position: 1 }])
    app.onLayerIdChange(1, "b", "road")
    app.onLayerCopy(1)
    expect(members()).toEqual(["road", "road-copy", "c"])
    app.onLayerDestroy(2)
    expect(members()).toEqual(["road", "c"])
    app.onMoveLayer({ oldIndex: 1, newIndex: 0 })
    expect(members()).toEqual(["c"])
    expect(app.state.mapStyle.layers.map(l => l.id)).toEqual(["road", "a", "c"])
    app.onUndo()
    expect(members()).toEqual(["road", "c"])
  })

  it("allocates free copy names across repeated copies and undo", () => {
    const app = editor()
    app.onLayerCopy(0)
    app.onLayerCopy(0)
    app.onUndo()
    app.onLayerCopy(0)
    const ids = app.state.mapStyle.layers.map(l => l.id)
    expect(new Set(ids).size).toBe(5)
    expect(ids.slice(0, 3)).toEqual(["a", "a-copy-2", "a-copy"])
    expect(useEditorUiStore.getState().errors).toEqual([])
  })

  it("leaves the active document, file and history intact when an import is unsafe", () => {
    const app = editor()
    const previous = app.state.mapStyle
    const revision = app.draftRevision
    const handle = { name: "working.json" } as FileSystemFileHandle
    useEditorUiStore.getState().setFileHandle(handle)
    for (const id of [undefined, 42]) {
      app.openStyle({ ...previous, layers: [{ type: "background", id: id as unknown as string }] })
      expect(app.state.mapStyle).toBe(previous)
      expect(app.draftRevision).toBe(revision)
      expect(useEditorUiStore.getState().fileHandle).toBe(handle)
      expect(useEditorUiStore.getState().infos.length).toBeGreaterThan(0)
      expect(app.saveStyle).not.toHaveBeenCalled()
    }
  })
})
