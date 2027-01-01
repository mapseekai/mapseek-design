// @vitest-environment jsdom
import { act, waitFor } from "@testing-library/react"
import { expect, expectTypeOf, it, vi } from "vitest"
import { mountDesignWorkbench, type WorkbenchDocumentHost, type WorkbenchHost } from "./index"
import { MAX_IMAGES, readMapImage, type MapImage } from "./lib/ai-map-runtime"
import { useEditorUiStore } from "./lib/store/editor-ui-store"

vi.mock("./components/MapMaplibreGl", () => ({ default: () => null }))

it("can use built-in panels with only storage and reports a failed open without mounting a draft", async () => {
  const root = document.createElement("div")
  document.body.append(root)
  const unsubscribe = vi.fn()
  const host: WorkbenchHost = {
    environment: { subscribe: () => unsubscribe },
    document: { async open() { throw new Error("Project unavailable") }, save: vi.fn() },
  }
  let unmount!: () => void
  try {
    await act(async () => { unmount = mountDesignWorkbench(root, undefined, host) })
    expect(root.querySelector('[role="alert"]')?.textContent).toContain("Project unavailable")
    expect(root.querySelector(".mapseek-workbench")).toBeNull()
    expect(host.document?.save).not.toHaveBeenCalled()
  } finally {
    act(() => unmount())
    root.remove()
  }
  expect(unsubscribe).toHaveBeenCalledOnce()
})

// Muse imports the image type and attachment limit from this subpath.
it("exposes the AI attachment contract used by Muse", () => {
  expect(MAX_IMAGES).toBeGreaterThan(0)
  expectTypeOf<Awaited<ReturnType<typeof readMapImage>>>().toEqualTypeOf<MapImage>()
})

it("mounts with host storage and map, saves through the host and releases the store", async () => {
  const container = document.createElement("div")
  document.body.append(container)
  const style = { version: 8 as const, id: "muse", sources: {}, layers: [] }
  const store = { save: vi.fn(), dispose: vi.fn(), getLatestStyle: async () => style }
  const host: WorkbenchHost = {
    ui: {
      toolsLabel: "Muse",
      toolbar: {
        primary: ({ editor }) => <button type="button" onClick={editor.handleSaveStyle}>Host save</button>,
      },
      assistant: () => <div />,
      loadError: () => <div />,
    },
    document: {
      open: vi.fn(async (changed, _confirm, initial) => {
        expect(initial).toBe(style)
        changed(style, { initialLoad: true, save: false })
        return store
      }),
      save: vi.fn(async () => {}),
      onSaved: vi.fn(),
    },
    rendering: { transformRequest: url => ({ url }), MapView: () => <div data-host-map="" /> },
    resources: { fonts: { labels: async () => undefined } },
  }
  let unmount: (() => void) | undefined
  try {
    await act(async () => { unmount = mountDesignWorkbench(container, style, host) })
    await waitFor(() => expect(container.querySelector("[data-host-map]")).toBeTruthy())
    expect(container.hasAttribute("data-workbench-root")).toBe(true)
    const save = Array.from(container.querySelectorAll("button")).find(b => b.textContent === "Host save")
    expect(save).toBeDefined()
    await act(async () => { save?.click() })
    expect(host.document?.save).toHaveBeenCalledWith(expect.objectContaining({ id: "muse" }), null)
    expect(host.document?.onSaved).toHaveBeenCalledOnce()
    expect(store.save).not.toHaveBeenCalled()
  } finally {
    act(() => unmount?.())
    container.remove()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  }
  expect(store.dispose).toHaveBeenCalledOnce()
  expect(container.hasAttribute("data-workbench-root")).toBe(false)
})

it("isolates selection, dialogs, and pending saves across two roots", async () => {
  const style = { version: 8 as const, id: "demo", sources: {}, layers: [
    { type: "background" as const, id: "a" }, { type: "background" as const, id: "b" },
  ] }
  type Editor = import("./components/App").App
  function State() {
    const index = useEditorUiStore(s => s.selectedLayerIndex)
    return <output data-selection={index} />
  }
  async function mount(save: NonNullable<WorkbenchDocumentHost["save"]>) {
    let editor!: Editor
    const root = document.createElement("div")
    document.body.append(root)
    const host: WorkbenchHost = {
      ui: {
        toolsLabel: "Tools",
        toolbar: { primary: ({ editor: app }) => { editor = app; return <State /> } },
        assistant: () => <div />,
        loadError: () => <div />,
      },
      document: {
        open: async changed => {
          changed(style)
          return { save: vi.fn(), getLatestStyle: async () => style }
        },
        save,
        onSaved: vi.fn(),
      },
      rendering: { transformRequest: url => ({ url }), MapView: () => null },
      resources: { fonts: { labels: async () => undefined } },
    }
    let unmount!: () => void
    await act(async () => { unmount = mountDesignWorkbench(root, style, host) })
    return { root, editor, dispose() { act(() => unmount()); root.remove() } }
  }
  let release!: () => void
  const task = new Promise<void>(resolve => { release = resolve })
  const save = vi.fn(async () => {})
  const a = await mount(() => task)
  const b = await mount(save)
  let pending!: Promise<void>
  try {
    act(() => {
      a.editor.onLayerSelect(0)
      b.editor.onLayerSelect(1)
      a.editor.toggleModal("export")
      pending = a.editor.handleSaveStyle()
    })
    expect(a.root.querySelector("[data-selection]")?.getAttribute("data-selection")).toBe("0")
    expect(b.root.querySelector("[data-selection]")?.getAttribute("data-selection")).toBe("1")
    expect(a.editor.uiStore.getState().remoteSaving).toBe(true)
    expect(b.editor.uiStore.getState().isOpen.export).toBe(false)
    await act(() => b.editor.handleSaveStyle())
    expect(save).toHaveBeenCalledOnce()
  } finally {
    a.dispose()
    release()
    await pending
    try {
      await act(() => b.editor.handleSaveStyle())
      expect(save).toHaveBeenCalledTimes(2)
      expect(b.editor.uiStore.getState().selectedLayerIndex).toBe(1)
    } finally {
      b.dispose()
    }
  }
})

it("contains the embedded layout, map events and shortcuts in an RTL host throughout mount and removal", async () => {
  const root = document.createElement("main")
  const header = document.createElement("header")
  const footer = document.createElement("footer")
  root.style.cssText = "width:500px;height:400px"
  footer.style.height = "1400px"
  const dir = document.body.dir
  const initial = location.href
  const state = history.state
  document.body.dir = "rtl"
  document.body.append(header, root, footer)
  const route = "/?view=list&modal=detail&layer=host#route"
  history.replaceState({ page: 7 }, "", route)
  const checkHost = () => {
    expect(document.body.dir).toBe("rtl")
    expect(location.pathname + location.search + location.hash).toBe(route)
    expect(history.state).toEqual({ page: 7 })
  }
  const style = { version: 8 as const, id: "test", sources: {}, layers: [{ type: "background" as const, id: "a" }] }
  let instance!: import("./components/App").App
  const host: WorkbenchHost = {
    ui: {
      toolsLabel: "Host",
      toolbar: { primary: ({ editor: app }) => { instance = app; return null } },
      assistant: () => <div />,
      loadError: () => <div />,
    },
    document: {
      open: async changed => {
        changed(style)
        return { save: vi.fn(), getLatestStyle: async () => style }
      },
      save: vi.fn(),
      onSaved: vi.fn(),
    },
    rendering: { transformRequest: url => ({ url }), MapView: () => null },
    resources: { fonts: { labels: async () => undefined } },
  }
  let stop: (() => void) | undefined
  try {
    await act(async () => { stop = mountDesignWorkbench(root, style, host) })
    const shell = root.querySelector(".mapseek-workbench")
    expect(shell?.hasAttribute("data-standalone")).toBe(false)
    expect(shell?.classList.contains("size-full")).toBe(true)
    expect(shell?.classList.contains("relative")).toBe(true)
    expect(root.querySelector("nav")?.classList.contains("absolute")).toBe(true)
    checkHost()
    act(() => {
      instance.onMapChange({ center: { lng: 12, lat: 34 }, zoom: 5 })
      instance.onLayerSelect(0)
    })
    expect(instance.mapRenderer().props.children[0].props.options.hash).toBe(false)
    checkHost()
    act(() => stop?.())
    stop = undefined
    expect(root.childElementCount).toBe(0)
    checkHost()
  } finally {
    act(() => stop?.())
    document.body.dir = dir
    history.replaceState(state, "", initial)
    header.remove()
    root.remove()
    footer.remove()
  }
})

it.each(["open", "legacy"])("protects the draft from %s until undo, even after a late response", async mode => {
  const root = document.createElement("div")
  document.body.append(root)
  const savedStyle = { id: "project", version: 8 as const, sources: {}, layers: [] }
  const draftStyle = { ...savedStyle, layers: [{ type: "background" as const, id: "draft" }] }
  const store = { save: vi.fn(), getLatestStyle: async () => savedStyle }
  let editor!: import("./components/App").App
  let late!: () => void
  const host: WorkbenchHost = {
    ui: {
      toolsLabel: "Tools",
      toolbar: { primary: ({ editor: app }) => { editor = app; return <button type="button" onClick={app.onUndo}>Revert draft</button> } },
      assistant: () => <div />,
      loadError: () => <div />,
    },
    document: {
      async open(changed, _confirm, _initial, { open }) {
        if (mode === "open") {
          open({ savedStyle, draftStyle })
          late = () => open({ savedStyle })
        } else {
          changed(savedStyle, { initialLoad: true, save: false })
          await Promise.resolve()
          changed(draftStyle, { save: false })
          late = () => changed(draftStyle, { save: false })
        }
        return store
      },
      save: vi.fn(),
      onSaved: vi.fn(),
    },
    rendering: { transformRequest: url => ({ url }), MapView: () => null },
    resources: { fonts: { labels: async () => undefined } },
  }
  let unmount!: () => void
  try {
    await act(async () => { unmount = mountDesignWorkbench(root, undefined, host) })
    expect(editor.state.mapStyle).toEqual(draftStyle)
    const leave = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(leave)
    expect(leave.defaultPrevented).toBe(true)
    expect(host.document?.save).not.toHaveBeenCalled()
    expect(store.save).not.toHaveBeenCalled()
    const undo = Array.from(root.querySelectorAll("button")).find(button => button.textContent === "Revert draft")
    act(() => undo?.click())
    expect(editor.state.mapStyle).toEqual(savedStyle)
    const clean = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(clean)
    expect(clean.defaultPrevented).toBe(false)
    act(() => editor.openStyle({ ...savedStyle, id: "next", name: "next" }))
    act(late)
    expect(editor.state.mapStyle.name).toBe("next")
  } finally {
    act(() => unmount())
    root.remove()
  }
})

it("keeps metadata from the saved style out of a recovered draft that removed its fonts", async () => {
  const root = document.createElement("div")
  document.body.append(root)
  const draftStyle = { id: "city", version: 8 as const, sources: {}, layers: [] }
  const savedStyle = { ...draftStyle, glyphs: "https://example.test/{fontstack}/{range}.pbf" }
  let resolve!: (value: Record<string, string>) => void
  const fonts = new Promise<Record<string, string>>(done => { resolve = done })
  let editor!: import("./components/App").App
  const host: WorkbenchHost = {
    document: {
      async open(_changed, _confirm, _seed, { open }) {
        open({ savedStyle, draftStyle })
        return { save: vi.fn(), getLatestStyle: async () => draftStyle }
      },
      save: vi.fn(),
    },
    resources: { fonts: { labels: () => fonts } },
    rendering: { MapView: () => null },
    ui: { toolbar: { primary: ({ editor: app }) => { editor = app; return null } } },
  }
  let stop!: () => void
  try {
    await act(async () => { stop = mountDesignWorkbench(root, undefined, host) })
    await act(async () => resolve({ F: "Saved" }))
    expect(editor.state.mapStyle).toEqual(draftStyle)
    expect(editor.uiStore.getState().fontNames).toEqual({})
    await act(async () => editor.onUndo())
    expect(editor.uiStore.getState().fontNames).toEqual({ F: "Saved" })
  } finally {
    act(() => stop())
    root.remove()
  }
})
