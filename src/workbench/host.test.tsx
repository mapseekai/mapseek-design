// @vitest-environment jsdom
import { act, waitFor } from "@testing-library/react"
import { expect, expectTypeOf, it, vi } from "vitest"
import { mountDesignWorkbench, type WorkbenchHost } from "./index"
import { MAX_IMAGES, readMapImage, type MapImage } from "./lib/ai-map-runtime"
import { useEditorUiStore } from "./lib/store/editor-ui-store"

vi.mock("./components/MapMaplibreGl", () => ({ default: () => null }))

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
    toolsLabel: "Muse",
    createStore: vi.fn(async (changed, _confirm, initial) => {
      expect(initial).toBe(style)
      changed(style, { initialLoad: true, save: false })
      return store
    }),
    save: vi.fn(async () => {}),
    saved: vi.fn(),
    request: url => ({ url }),
    fonts: async () => undefined,
    MapView: () => <div data-host-map="" />,
    actions: editor => <button type="button" onClick={editor.handleSaveStyle}>Host save</button>,
    resources: (_, panel) => panel,
    assistant: () => <div />,
    loadError: () => <div />,
  }
  let unmount: (() => void) | undefined
  try {
    await act(async () => { unmount = mountDesignWorkbench(container, style, host) })
    await waitFor(() => expect(container.querySelector("[data-host-map]")).toBeTruthy())
    expect(container.hasAttribute("data-workbench-root")).toBe(true)
    const save = Array.from(container.querySelectorAll("button")).find(b => b.textContent === "Host save")
    expect(save).toBeDefined()
    await act(async () => { save?.click() })
    expect(host.save).toHaveBeenCalledWith(expect.objectContaining({ id: "muse" }), null)
    expect(host.saved).toHaveBeenCalledOnce()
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
  type Editor = Parameters<WorkbenchHost["actions"]>[0]
  function State() {
    const index = useEditorUiStore(s => s.selectedLayerIndex)
    return <output data-selection={index} />
  }
  async function mount(save: WorkbenchHost["save"]) {
    let editor!: Editor
    const root = document.createElement("div")
    document.body.append(root)
    const host: WorkbenchHost = {
      toolsLabel: "Tools",
      createStore: async changed => {
        changed(style)
        return { save: vi.fn(), getLatestStyle: async () => style }
      },
      save, saved: vi.fn(), request: url => ({ url }), fonts: async () => undefined,
      MapView: () => null, resources: (_, panel) => panel,
      actions: app => { editor = app; return <State /> },
      assistant: () => <div />, loadError: () => <div />,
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
  let instance!: Parameters<WorkbenchHost["actions"]>[0]
  const host: WorkbenchHost = {
    toolsLabel: "Host",
    createStore: async changed => {
      changed(style)
      return { save: vi.fn(), getLatestStyle: async () => style }
    },
    save: vi.fn(), saved: vi.fn(), request: url => ({ url }), fonts: async () => undefined,
    MapView: () => null, actions: app => { instance = app; return <span /> },
    resources: (_, panel) => panel, assistant: () => <div />, loadError: () => <div />,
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
