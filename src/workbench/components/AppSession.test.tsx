// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { fireEvent, waitFor } from "@testing-library/react"
import { App, type WorkbenchDocumentHost, type WorkbenchHost, type WorkbenchStoreContext } from "./App"
import { StyleStore } from "../lib/store/stylestore"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

vi.mock("./MapMaplibreGl", () => ({ default: () => null }))

const style = { id: "draft", version: 8 as const, name: "active", sources: {}, layers: [] }
const apps: App[] = []

function makeHost(overrides: Partial<WorkbenchHost> = {}): WorkbenchHost {
  return {
    ...overrides,
    ui: {
      toolsLabel: "Tools",
      toolbar: { primary: () => <div /> },
      assistant: () => <div />,
      loadError: () => <button>Retry</button>,
    },
    document: {
      open: async changed => {
        changed(style)
        return new StyleStore()
      },
      save: vi.fn(async () => {}),
      onSaved: vi.fn(),
      ...overrides.document,
    },
    rendering: { MapView: () => null, ...overrides.rendering },
  }
}

function deferredSave() {
  let resolve!: () => void
  const promise = new Promise<void>(done => { resolve = done })
  return { promise, resolve }
}

it("refreshes editor metadata for unchanged URLs only when the host changes rendering scope", async () => {
  let notify!: () => void
  let scope = "one"
  const documentStyle = {
    ...style,
    glyphs: "https://example.test/fonts/{fontstack}/{range}.pbf",
    sprite: "https://example.test/sprite",
    sources: { roads: { type: "vector" as const, url: "https://example.test/roads" } },
  }
  const request = vi.fn(async (url: string, _type: string, _signal: AbortSignal) => ({ url, headers: { "x-scope": scope } }))
  const host = makeHost({
    rendering: { scopeKey: () => scope, transformRequest: request },
    environment: { subscribe(fn) { notify = fn; return () => {} } },
    document: { open: async changed => { changed(documentStyle); return new StyleStore() } },
    resources: { fonts: { labels: async () => ({ [scope]: scope }) } },
  })
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const key = new Headers(init.headers).get("x-scope") ?? "missing"
    if (url.endsWith(".png")) return { ok: true, blob: async () => new Blob(["png"]) }
    if (url.endsWith(".json")) return Response.json({ [key]: { x: 0, y: 0, width: 2, height: 2 } })
    return Response.json({ vector_layers: [{ id: key, fields: {} }] })
  }))
  try {
    const app = editor({ host })
    await app.componentDidMount()
    const verify = async (key: string) => {
      await app.fetchSources()
      await app.updateIcons(documentStyle.sprite)
      await waitFor(() => {
        const state = app.uiStore.getState()
        expect(state.sources.roads.layers).toEqual([key])
        expect(state.fontNames).toEqual({ [key]: key })
        expect(state.spec.$root.sprite?.values).toEqual([key])
      })
    }
    await verify("one")
    expect(request.mock.calls.map(call => call[1])).toEqual(expect.arrayContaining(["Source", "SpriteJSON", "SpriteImage"]))
    const firstScope = request.mock.calls[0][2]
    const sample = () => {
      const resolved = { type: "vector" as const, tiles: ["https://example.test/{z}/{x}/{y}.pbf"] }
      app.mapRenderer().props.children[0].props.onSourcesResolved({ roads: resolved })
      const runtime = { vectorLayerIds: ["places"], serialize: () => resolved }
      const map = {
        style: { tileManagers: { roads: { _source: runtime } } },
        querySourceFeatures: () => [{ properties: { name: scope }, geometry: { type: "Point" } }],
      } as unknown as Parameters<typeof app.layerWatcher.analyzeVectorLayerFields>[0]
      app.layerWatcher.analyzeVectorLayerFields(map)
    }
    sample()
    const layer = JSON.stringify(["roads", "places"])
    expect(app.uiStore.getState().vectorLayers[layer].name).toEqual({ one: {} })
    request.mockClear()
    notify()
    await verify("one")
    expect(request).not.toHaveBeenCalled()
    expect(firstScope.aborted).toBe(false)
    scope = "two"
    notify()
    expect(firstScope.aborted).toBe(true)
    expect(app.uiStore.getState().vectorLayers).toEqual({})
    await verify("two")
    sample()
    expect(app.uiStore.getState().geometryTypes[layer]).toEqual(["Point"])
    expect(app.uiStore.getState().vectorLayers[layer].name).toEqual({ two: {} })
    expect(app.state.mapStyle).toEqual(documentStyle)
  } finally {
    vi.unstubAllGlobals()
  }
})

function editor(props: Partial<React.ComponentProps<typeof App>> = {}) {
  const app = new App({ confirm: async () => true, initialStyle: style, ...props })
  app.setState = ((patch: object) => { app.state = { ...app.state, ...patch } }) as typeof app.setState
  vi.spyOn(app, "forceUpdate").mockImplementation(() => {})
  apps.push(app)
  return app
}

afterEach(async () => {
  for (const app of apps.splice(0)) app.componentWillUnmount()
  localStorage.clear()
  history.replaceState(null, "", "/")
  useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  vi.useRealTimers()
})

it.each([50, 350])("ignores edits to the placeholder during a %i ms load", async (delay) => {
  vi.useFakeTimers()
  const store = new StyleStore()
  store.save(style)
  const createStore: NonNullable<WorkbenchDocumentHost["open"]> = async changed => {
    await new Promise(resolve => setTimeout(resolve, delay))
    changed(style, { initialLoad: true, save: false })
    return store
  }
  const app = editor({ host: makeHost({ document: { open: createStore } }) })
  const loading = app.componentDidMount()
  app.handleStyleNameChange("early")
  await vi.advanceTimersByTimeAsync(500)
  await loading
  expect(app.revisionStore.length).toBe(1)
  expect(app.revisionStore.current).toEqual(style)
  expect(await store.getLatestStyle()).toEqual(style)
  expect(app.state.mapStyle).toEqual(style)
})

it("leaves the invalid backup intact on no-op keyboard undo and redo", async () => {
  const store = new StyleStore()
  store.save(style)
  store.save({ ...style, layers: [{ id: "bad", type: "background", paint: { "background-opacity": 2 } }] })
  const app = editor()
  await app.componentDidMount()
  const revision = app.draftRevision
  for (const key of ["z", "y"]) {
    fireEvent.keyDown(document.body, { key, ctrlKey: true })
    await app.flushPendingDraft()
    expect(localStorage.getItem("mapseek-design:invalid:draft")).toContain("bad")
    expect(app.draftRevision).toBe(revision)
  }
  app.handleStyleNameChange("fixed")
  await app.flushPendingDraft()
  expect(localStorage.getItem("mapseek-design:invalid:draft")).toBeNull()
})

it("resets chat approvals when a different document is opened", async () => {
  const app = editor()
  await app.componentDidMount()
  const chat = app["ai"]
  chat.setState({ approval: "full", prompt: "old request" })
  app.openStyle({ ...style, id: "next" })
  expect(app.revisionStore.length).toBe(1)
  app.onUndo()
  expect(app.state.mapStyle.id).toBe("next")
  expect(chat.getState()).toMatchObject({ approval: "ask", prompt: "" })
})

it("leaves the host route intact including the style parameter and hash", async () => {
  const url = "/?style=dark&view=inspect&layer=host&modal=help#route"
  history.replaceState({ page: 7 }, "", url)
  const confirm = vi.fn(async () => false)
  const app = editor({ shortcutRoot: document.createElement("div"), confirm })
  await app.componentDidMount()
  app.setSideView("sources")
  expect(confirm).not.toHaveBeenCalled()
  expect(location.pathname + location.search + location.hash).toEqual(url)
  expect(history.state).toEqual({ page: 7 })
  expect(app.mapRenderer().props.children[0].props.options.hash).toBe(false)
})

const twoLayers = { ...style, layers: ["a", "b"].map(id => ({ id, type: "background" as const })) }

it("shows the host error on load failure and ignores rejections after unmount", async () => {
  for (const unmount of [false, true]) {
    const host = makeHost({ document: { open: async () => { throw Error("load failure") } } })
    const app = editor({ host })
    const loading = app.componentDidMount()
    if (unmount) app.componentWillUnmount()
    await loading
    expect(app.uiStore.getState().loadFailed).toBe(!unmount)
    if (!unmount) expect(app.render().props.children).toBe("Retry")
    expect(app.styleStore).toBeNull()
    expect(app.state.loaded).toBe(false)
    app.handleStyleNameChange("early")
    await app.flushPendingDraft()
    expect(localStorage.length).toBe(0)
  }
})

it.each(["newer", "latest error", "explicit", "unmounted"])("ignores stale autosave feedback after %s", async mode => {
  const app = editor({ host: makeHost() })
  app.onStyleChanged(style, { initialLoad: true, save: false })
  let reject!: (err: Error) => void
  const first = new Promise<typeof style>((_, fail) => { reject = fail })
  const save = vi.fn().mockReturnValueOnce(first)
  app.styleStore = { save, getLatestStyle: async () => style }
  app.handleStyleNameChange("first")
  const pending = app.flushPendingDraft()
  if (mode === "explicit") await app.handleSaveStyle()
  else if (mode === "unmounted") app.componentWillUnmount()
  else {
    app.handleStyleNameChange("second")
    if (mode === "latest error") save.mockRejectedValueOnce(Error("recent"))
    else save.mockResolvedValueOnce(style)
    await app.flushPendingDraft()
  }
  reject(Error("stale"))
  await pending
  expect(app.state.saveStatus === "error").toBe(mode === "latest error")
  expect(app.uiStore.getState().infos.join(" ")).not.toContain("stale")
  if (mode === "latest error") expect(app.uiStore.getState().infos.join(" ")).toContain("recent")
})

it.each(["history", "pick"] as const)("blocks import and export during %s preview", async mapTool => {
  const app = editor({ initialStyle: twoLayers })
  await app.componentDidMount()
  app.onLayerSelect(1)
  const before = app.state.mapStyle
  app.state = { ...app.state, mapTool, ...(mapTool === "pick" ? { layerPreview: style } : { historyPreview: style }) }
  for (const key of ["e", "o"]) fireEvent.keyUp(document.body, { key })
  app.openStyle({ ...style, id: "other" }, {} as FileSystemFileHandle)
  expect(app.uiStore.getState().isOpen).toMatchObject({ open: false, export: false })
  expect(app.uiStore.getState().fileHandle).toBeFalsy()
  expect(app.uiStore.getState().selectedLayerIndex).toBe(1)
  expect(app.state.mapStyle).toBe(before)
  app.setMapTool(null)
  fireEvent.keyUp(document.body, { key: "o" })
  expect(app.uiStore.getState().isOpen.open).toBe(true)
})

it("resolves a hit in the last valid preview by layer ID, ignoring removed layers", async () => {
  const app = editor({ initialStyle: twoLayers })
  await app.componentDidMount()
  const hit = () => app.mapRenderer().props.children[0].props.onLayerSelect(1)
  const invalid = { ...twoLayers.layers[1], paint: { "background-opacity": 2 } }
  app.onLayerChanged(1, invalid)
  app.onMoveLayer({ oldIndex: 1, newIndex: 0 })
  app.uiStore.getState().clearSelectedLayer()
  hit()
  expect(app.uiStore.getState().selectedLayerIndex).toBe(0)
  app.onStyleChanged({ ...twoLayers, layers: [{ ...invalid, id: "c" }, twoLayers.layers[0]] })
  app.uiStore.getState().clearSelectedLayer()
  hit()
  expect(app.uiStore.getState().selectedLayerIndex).toBeNull()
  app.onStyleChanged(twoLayers)
  hit()
  expect(app.uiStore.getState().selectedLayerIndex).toBe(1)
})

it("restricts deep links to complete indices, matching hashes and known editor states", () => {
  const app = editor()
  const ui = app.uiStore
  ui.getState().setSelectedLayer(0, "a")
  for (const invalid of ["-~1x", "-~-1", "-~1~2", "-~2", "123oops~1", "-~1.0"]) {
    history.replaceState({}, "", "/?view=grid&modal=foo&layer=" + invalid)
    app.getInitialStateFromUrl(twoLayers)
    expect(ui.getState().selectedLayerIndex).toBe(0)
    expect(ui.getState().mapState).toBe("map")
    expect(ui.getState().isOpen).not.toHaveProperty("foo")
  }
  history.replaceState({}, "", "/?view=inspect&modal=debug,foo,settings,globalState,codeEditor&layer=-~1")
  app.onStyleChanged(twoLayers, { initialLoad: true, save: false })
  expect(ui.getState()).toMatchObject({ mapState: "inspect", selectedLayerIndex: 1, isOpen: { debug: true } })
  app.setStateInUrl()
  expect(new URL(location.href).searchParams.get("modal")).toBe("debug")
  ui.getState().clearSelectedLayer()
  app.getInitialStateFromUrl(twoLayers)
  expect(ui.getState().selectedLayerIndex).toBe(1)
})

it("skips invalid previews and confirms restoring a valid version over an invalid draft", async () => {
  const confirm = vi.fn(async () => true)
  const app = editor({ initialStyle: twoLayers, confirm })
  await app.componentDidMount()
  const first = app.state.mapStyle
  const invalid = { ...twoLayers, layers: [{ ...twoLayers.layers[0], paint: { "background-opacity": 2 } }] }
  app.onStyleChanged(invalid)
  app.handleStyleNameChange("another invalid draft")
  app.onStyleChanged({ ...twoLayers, name: "valid again" })
  app.setMapTool("history")
  app.previewRevision(1)
  expect(app.state.historyPreview).toBeUndefined()
  app.onUndo()
  expect(app.uiStore.getState().errors.length).toBeGreaterThan(0)
  app.previewRevision(0)
  expect(app.state.historyPreview).toBe(first)
  await expect(app.replaceCartography(first, app.draftRevision - 1, true)).rejects.toThrow("AI_REVISION_CONFLICT")
  app.uiStore.getState().setDraftErrors("editor", ["unfinished"])
  await expect(app.replaceCartography(first, app.draftRevision, true)).rejects.toThrow("AI_EDITOR_NOT_READY")
  app.uiStore.getState().setDraftErrors("editor", [])
  confirm.mockResolvedValueOnce(false)
  await app.replaceCartography(first, app.draftRevision, true)
  expect(app.state.historyPreview).toBe(first)
  await app.replaceCartography(first, app.draftRevision, true)
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(app.state.historyPreview).toBeUndefined()
  expect(app.uiStore.getState().errors).toEqual([])
  expect(app.state.mapStyle).toEqual(first)
  app.onUndo()
  expect(app.uiStore.getState().errors.length).toBeGreaterThan(0)
})

it("clears recovered draft errors but keeps newer failures over a late explicit host result", async () => {
  const explicit = deferredSave()
  const host = makeHost({ document: { save: () => explicit.promise } })
  const app = editor({ host })
  app.onStyleChanged(style, { initialLoad: true, save: false })
  const save = vi.fn().mockRejectedValueOnce(Error("old")).mockResolvedValueOnce(style).mockRejectedValueOnce(Error("latest"))
  app.styleStore = { save, getLatestStyle: async () => style }
  app.handleStyleNameChange("first")
  await app.flushPendingDraft()
  expect(app.uiStore.getState().infos.join()).toContain("old")
  app.handleStyleNameChange("second")
  await app.flushPendingDraft()
  expect(app.uiStore.getState().infos).toEqual([])
  const pending = app.handleSaveStyle()
  app.handleStyleNameChange("third")
  await app.flushPendingDraft()
  explicit.resolve()
  await pending
  expect(app.state.saveStatus).toBe("error")
  expect(app.uiStore.getState().infos.join()).toContain("latest")
  expect(host.document?.onSaved).not.toHaveBeenCalled()
})

it("finishes a host retry when a newer background draft succeeds first", async () => {
  const retry = deferredSave()
  const host = makeHost({
    document: {
      save: vi.fn().mockRejectedValueOnce(Error("offline")).mockReturnValueOnce(retry.promise),
    },
  })
  const app = editor({ host })
  app.onStyleChanged(style, { initialLoad: true, save: false })
  app.styleStore = { save: value => value, getLatestStyle: async () => style }
  await app.handleSaveStyle()
  await app.flushPendingDraft()
  expect(app.uiStore.getState().infos.join()).toContain("offline")
  const pending = app.handleSaveStyle()
  app.handleStyleNameChange("later")
  await app.flushPendingDraft()
  retry.resolve()
  await pending
  expect(app.uiStore.getState().infos).toEqual([])
  expect(app.state.saveStatus).toBe("idle")
  expect(app.uiStore.getState().remoteSaving).toBe(false)
})

it("does not cache the previous document's camera while a newly opened style is invalid", async () => {
  const app = editor()
  await app.componentDidMount()
  const other = { ...twoLayers, id: "other", center: [10, 20] as [number, number], zoom: 3 }
  app.openStyle({ ...other, layers: [{ ...twoLayers.layers[0], paint: { "background-opacity": 2 } }] })
  const map = () => app.mapRenderer().props.children[0].props
  expect(map().documentId).toBeUndefined()
  app.onStyleChanged(other)
  expect(map().documentId).toBe("other")
  expect(map().mapStyle.center).toEqual([10, 20])
})

it.each([true, false])("retains explicit failures without hiding later draft failures (draft succeeds %s)", async ok => {
  let reject!: (error: Error) => void
  const pending = new Promise<void>((_, fail) => { reject = fail })
  const host = makeHost({ document: { save: () => pending } })
  const app = editor({ host })
  app.onStyleChanged(style, { initialLoad: true, save: false })
  app.styleStore = {
    save: async value => {
      if (!ok) throw new Error("draft failed")
      return value
    },
    getLatestStyle: async () => style,
  }
  const explicit = app.handleSaveStyle()
  app.handleStyleNameChange("later")
  await app.flushPendingDraft()
  reject(Error("host failed"))
  await explicit
  expect(app.state.saveStatus).toBe("error")
  expect(app.uiStore.getState().infos.join()).toContain(ok ? "host failed" : "draft failed")
})

it("keeps the placeholder read-only when a host resolves storage before delivering its document", async () => {
  let deliver!: Parameters<NonNullable<WorkbenchDocumentHost["open"]>>[0]
  const store = { save: vi.fn(), getLatestStyle: async () => style }
  const createStore: NonNullable<WorkbenchDocumentHost["open"]> = async changed => { deliver = changed; return store }
  const host = makeHost({ document: { open: createStore } })
  const app = editor({ host })
  await app.componentDidMount()
  expect(app.state.loaded).toBe(false)
  app.handleStyleNameChange("early")
  await app.handleSaveStyle()
  await app.flushPendingDraft()
  expect(host.document?.save).not.toHaveBeenCalled()
  expect(store.save).not.toHaveBeenCalled()
  deliver(twoLayers)
  expect(app.state.loaded).toBe(true)
  expect(app.revisionStore.entries.map((_, i) => app.revisionStore.at(i))).toEqual([twoLayers])
})

it("recomputes dirty status if the user edits back to the old baseline while a host write is pending", async () => {
  const task = deferredSave()
  const app = editor({ host: makeHost({ document: { save: () => task.promise } }) })
  app.onStyleChanged(style, { initialLoad: true, save: false })
  app.styleStore = { save: value => value, getLatestStyle: async () => style }
  app.handleStyleNameChange("first")
  const saving = app.handleSaveStyle()
  app.handleStyleNameChange(style.name)
  await app.flushPendingDraft()
  task.resolve()
  await saving
  expect(app.hasUnsavedChanges()).toBe(true)
  expect(app.state.saveStatus).toBe("idle")
})

it("reports an unusable first document instead of unlocking the placeholder", async () => {
  const createStore: NonNullable<WorkbenchDocumentHost["open"]> = async changed => {
    changed({ ...style, layers: [twoLayers.layers[0], twoLayers.layers[0]] })
    return new StyleStore()
  }
  const app = editor({ host: makeHost({ document: { open: createStore } }) })
  await app.componentDidMount()
  expect(app.state.loaded).toBe(false)
  expect(app.render().props.children).toBe("Retry")
  expect(app.revisionStore.length).toBe(0)
})

const recovered = { ...style, name: "draft" }

it.each(["saved only", "equal draft", "recovered draft", "legacy draft"])("opens %s before the store resolves", async mode => {
  const task = deferredSave()
  const store = { save: vi.fn(), getLatestStyle: async () => style }
  const host = makeHost({
    document: {
      async open(changed, _confirm, _initial, { open }) {
        if (mode === "legacy draft") {
          changed(style, { initialLoad: true, save: false })
          await Promise.resolve()
          changed(recovered, { save: false })
        } else {
          const draftStyle = mode === "saved only" ? undefined : mode === "equal draft" ? { ...style } : recovered
          open({ savedStyle: style, draftStyle })
        }
        await task.promise
        return store
      },
    },
  })
  const app = editor({ host })
  const loading = app.componentDidMount()
  app.handleStyleNameChange("early edit")
  await app.handleSaveStyle()
  expect(app.state.loaded).toBe(false)
  task.resolve()
  await loading
  const dirty = mode === "recovered draft" || mode === "legacy draft"
  expect(app.state.loaded).toBe(true)
  expect(app.state.mapStyle).toEqual(dirty ? recovered : style)
  expect(app.state.saveStatus).toBe(dirty ? "idle" : "success")
  expect(app.hasUnsavedChanges()).toBe(dirty)
  expect(app.revisionStore.entries.map((_, i) => app.revisionStore.at(i))).toEqual(dirty ? [style, recovered] : [style])
  await app.flushPendingDraft()
  expect(store.save).not.toHaveBeenCalled()
  expect(host.document?.save).not.toHaveBeenCalled()
  expect(host.document?.onSaved).not.toHaveBeenCalled()
  app.onUndo()
  expect(app.state.mapStyle).toEqual(style)
  expect(app.hasUnsavedChanges()).toBe(false)
})

it("accepts one delayed open and advances its baseline only on a successful host save", async () => {
  let context!: WorkbenchStoreContext
  const host = makeHost({
    document: {
      async open(_changed, _confirm, _initial, current) {
        context = current
        return { save: value => value, getLatestStyle: async () => style }
      },
      save: vi.fn().mockRejectedValueOnce(Error("offline")).mockResolvedValueOnce(undefined),
    },
  })
  const app = editor({ host })
  await app.componentDidMount()
  expect(app.state.loaded).toBe(false)
  context.open({ savedStyle: style, draftStyle: recovered })
  expect(app.state.loaded).toBe(true)
  await app.handleSaveStyle()
  expect(app.savedStyle).toEqual(style)
  expect(app.hasUnsavedChanges()).toBe(true)
  expect(host.document?.onSaved).not.toHaveBeenCalled()
  await app.handleSaveStyle()
  expect(app.savedStyle).toEqual(recovered)
  expect(app.hasUnsavedChanges()).toBe(false)
  expect(host.document?.onSaved).toHaveBeenCalledOnce()
  app.onUndo()
  expect(app.hasUnsavedChanges()).toBe(true)
  context.open({ savedStyle: recovered })
  expect(app.state.mapStyle).toEqual(style)
})

it.each([{ ...style, id: "other" }, { ...style, layers: [...twoLayers.layers, ...twoLayers.layers] }])(
  "rejects incompatible draft %j before installing either revision",
  async draftStyle => {
    let context!: WorkbenchStoreContext
    const app = editor({ host: makeHost({
      document: {
        async open(_changed, _confirm, _initial, current) {
          context = current
          return new StyleStore()
        },
      },
    }) })
    await app.componentDidMount()
    context.open({ savedStyle: style, draftStyle })
    expect(app.state.loaded).toBe(false)
    expect(app.render().props.children).toBe("Retry")
    expect(app.revisionStore.length).toBe(0)
  },
)

it("aborts host initialization and disposes late storage on unmount", async () => {
  const task = deferredSave()
  const dispose = vi.fn()
  let context!: WorkbenchStoreContext
  const app = editor({ host: makeHost({
    document: {
      async open(_changed, _confirm, _initial, current) {
        context = current
        await task.promise
        current.open({ savedStyle: style, draftStyle: recovered })
        return { save: value => value, getLatestStyle: async () => style, dispose }
      },
    },
  }) })
  const loading = app.componentDidMount()
  expect(context.signal.aborted).toBe(false)
  app.componentWillUnmount()
  expect(context.signal.aborted).toBe(true)
  task.resolve()
  await loading
  expect(dispose).toHaveBeenCalledOnce()
  expect(app.revisionStore.length).toBe(0)
})

it("accepts a save-only host with the built-in document store", async () => {
  const save = vi.fn()
  const app = editor({ host: { document: { save } } })
  await app.componentDidMount()
  expect(app.styleStore).toBeInstanceOf(StyleStore)
  app.handleStyleNameChange("Save only")
  await app.handleSaveStyle()
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: "Save only" }), null)
})

it("uses the supplied store for explicit saves when only open is provided", async () => {
  const save = vi.fn()
  const app = editor({ host: { document: {
    async open(_change, _confirm, _seed, context) {
      context.open({ savedStyle: style })
      return { save, getLatestStyle: async () => style }
    },
  } } })
  await app.componentDidMount()
  app.handleStyleNameChange("Open only")
  await app.handleSaveStyle()
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: "Open only" }), "valid")
})
