import { beforeEach, describe, expect, it, vi } from "vitest"
import { isValidElement } from "react"

const { mapMaplibreGlMock } = vi.hoisted(() => ({
  mapMaplibreGlMock: vi.fn(() => null),
}))

vi.mock("./MapMaplibreGl", () => ({
  default: mapMaplibreGlMock,
}))

vi.mock("maplibre-gl", () => ({}))

vi.mock("./MapOpenLayers", () => ({
  default: () => null,
}))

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

  it("shares map tool edits, manual edits and undo; refuses stale revisions without saving", async () => {
    const app = new App({ confirm: async () => true })
    // Exercise the real change pipeline without mounting the map renderer.
    app.setState = ((patch: object, done?: () => void) => {
      app.state = { ...app.state, ...patch }
      done?.()
    }) as typeof app.setState
    vi.spyOn(app, "saveStyle").mockImplementation(() => {})
    vi.spyOn(app, "scheduleFetchSources").mockImplementation(() => {})
    vi.spyOn(app, "setStateInUrl").mockImplementation(() => {})
    app.state = { ...app.state, editingMode: "tools", loaded: true }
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
    await app.applyCartography(args)
    expect(app.state.mapStyle.layers[0].paint).toMatchObject({ "background-color": "#111111" })
    await expect(app.applyCartography(args)).rejects.toThrow("AI_REVISION_CONFLICT")
    app.setSideView("layers")
    expect(app.state.editingMode).toBe("manual")
    expect(app.state.mapStyle.layers[0].paint).toMatchObject({ "background-color": "#111111" })
    useEditorUiStore.getState().setInfos([])
    app.onUndo()
    expect(useEditorUiStore.getState().infos).toEqual([])
    expect(app.state.mapStyle.layers[0].paint).toMatchObject({ "background-color": "#ffffff" })
    app.onRedo()
    expect(useEditorUiStore.getState().infos).toEqual([])
    expect(app.state.mapStyle.layers[0].paint).toMatchObject({ "background-color": "#111111" })
    app.setState({ editingMode: "tools", historyPreview: initial })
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

  it("reopens a minimized map tools panel from the selected toolbar entry", () => {
    const app = new App({ confirm: async () => true })
    app.state = { ...app.state, editingMode: "tools", toolsOpen: false }
    const update = vi.spyOn(app, "setState").mockImplementation(() => {})
    const toolbar = app.render().props.toolbar
    const group = toolbar.props.children.props.children[0]
    const entry = group.props.children.find(
      (child: { props: { "aria-label"?: string } }) =>
        child.props["aria-label"] === "Map design tools",
    )
    entry.props.onClick()
    expect(update).toHaveBeenCalledExactlyOnceWith({ toolsOpen: true })
  })

  it("exposes property inspection in manual mode and keeps map tool picking exclusive", () => {
    const app = new App({ confirm: async () => true })
    app.setState = ((patch: object) => {
      app.state = { ...app.state, ...patch }
    }) as typeof app.setState
    vi.spyOn(app, "setStateInUrl").mockImplementation(() => {})
    vi.spyOn(app, "_getRenderer").mockReturnValue("mlgljs")
    const controls = () => app.render().props.toolbar.props.children.props.children
    const inspect = () =>
      controls().find((child: any) => child?.props?.["aria-label"] === "Inspect properties")
    expect(inspect().props["aria-pressed"]).toBe(false)
    inspect().props.onClick()
    expect(useEditorUiStore.getState().mapState).toBe("inspect")
    expect(inspect().props["aria-pressed"]).toBe(true)
    inspect().props.onClick()
    expect(useEditorUiStore.getState().mapState).toBe("map")
    inspect().props.onClick()
    controls()[0].props.onValueChange(["tools"])
    expect(useEditorUiStore.getState().mapState).toBe("map")
    expect(inspect()).toBeUndefined()
    app
      .getKeyboardShortcuts()
      .find((shortcut) => shortcut.key === "i")!
      .handler()
    expect(useEditorUiStore.getState().mapState).toBe("map")
  })

  it("accepts inspection shortcuts from the map canvas while leaving text entry and modified keys alone", () => {
    const app = new App({ confirm: async () => true })
    vi.spyOn(app, "setStateInUrl").mockImplementation(() => {})
    const canvas = { closest: vi.fn(() => null) }
    app.mapInstance = { getCanvas: () => canvas } as any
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

  it("opens the JSON/image export dialog from the toolbar", () => {
    const app = new App({ confirm: async () => true })
    const layout = app.render()
    expect(isValidElement(layout)).toBe(true)
    const toolbar = layout.props.toolbar
    expect(useEditorUiStore.getState().isOpen.export).toBe(false)
    toolbar.props.onExport()
    expect(useEditorUiStore.getState().isOpen.export).toBe(true)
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
        props: { children: { props: unknown } }
      }
    ).props.children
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
  it("keeps the saved camera in map tool edits and undo, including after a failed save", async () => {
    const app = new App({ confirm: async () => true })
    app.setState = ((patch: object, done?: () => void) => {
      app.state = { ...app.state, ...patch }
      done?.()
    }) as typeof app.setState
    vi.spyOn(app, "saveStyle").mockImplementation(() => {})
    vi.spyOn(app, "scheduleFetchSources").mockImplementation(() => {})
    vi.spyOn(app, "setStateInUrl").mockImplementation(() => {})
    app.state = { ...app.state, loaded: true, editingMode: "tools" }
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
    app.setState = ((patch: any) => {
      app.state = { ...app.state, ...patch }
    }) as any
    await app.handleSaveStyle()
    expect(save).not.toHaveBeenCalled()
    expect(useEditorUiStore.getState().infos.join()).toContain("missing")
    expect(app.state.saveStatus).toBe("error")
  })
})
