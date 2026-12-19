import { validateLayerEdit } from "../lib/validate-layer-edit"
import { toggleVisibility } from "../lib/layer-visibility"
import React from "react"
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconPointer, IconMessage, IconHistory, IconX, IconSparkles,
  IconListDetails,
} from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { ToggleGroup, ToggleGroupItem } from "../ui/components/toggle-group"
import { createCartographySession, emptyConversation } from "../lib/store/cartography-session"
import type { MapTool, PickContext } from "./MapDesignTools"
import { useConfirm, type ConfirmOptions } from "../ui/components/confirm-dialog"
import cloneDeep from "lodash.clonedeep"
import clamp from "lodash.clamp"
import buffer from "buffer"
import get from "lodash.get"
import { arrayMoveMutable } from "array-move"
import { createEditorFolderSelector, dropLayer, fileIntoFolder, folderKey, readFolders, type Folder } from "../lib/layer-folders"
import hash from "string-hash"
import { PMTiles } from "pmtiles"
import type {
  Map,
  LayerSpecification,
  StyleSpecification,
  ValidationError,
  SourceSpecification,
} from "maplibre-gl"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { RevisionStore } from "../../revisions"
import type { StyleFieldSpec, StyleSpecRoot } from "../../style-spec-types"

import { MapResources, MapResourcesContext } from "../lib/map-resources"
import MapMaplibreGl from "./MapMaplibreGl"
import type { OpenLayersCamera } from "./MapOpenLayers"
import LayerList from "./LayerList"
import LayerEditor from "./LayerEditor"
import { MapToolLoading } from "./MapToolLoading"
import { type MapState, type ModalTypes, type SaveStatus } from "./AppToolbar"
import AppToolbar from "./AppToolbar"
import AppLayout from "./AppLayout"
import AppIconRail from "./AppIconRail"

import i18n from "../i18n"
import EditorFeedback from "./EditorFeedback"
import CodeEditor from "./CodeEditor"
import { lazyModal, lazyPanel } from "./lazy-panel"

const MapOpenLayers = lazyPanel(
  () => import("./MapOpenLayers"),
  "Loading map…",
  "Could not load OpenLayers.",
)
const AICartographyPanel = lazyPanel(
  () => import("./AICartographyPanel"),
  "正在加载 AI 配图…",
  "无法加载 AI 配图，请重试。",
)
const MapDesignTools = lazyPanel(
  () => import("./MapDesignTools"),
  null,
  "Could not open map design tools.",
  MapToolLoading,
)
const SettingsPanel = lazyPanel(() => import("./SettingsPanel"), "Loading panel…", "Could not open panel.")
const resourcePanels = {
  sources: lazyPanel(() => import("./SourcesPanel"), "Loading panel…", "Could not open panel."),
  fonts: lazyPanel(() => import("./FontsPanel"), "Loading panel…", "Could not open panel."),
  icons: lazyPanel(() => import("./IconsPanel"), "Loading panel…", "Could not open panel."),
}
function preloadSidePanel(view: AppSideView) {
  if (view === "settings") SettingsPanel.preload()
  else if (view !== "layers" && view !== "codeEditor") resourcePanels[view].preload()
}
const ModalExport = lazyModal(() => import("./modals/ModalExport"))
const ModalSources = lazyModal(() => import("./modals/ModalSources"))
const ModalOpen = lazyModal(() => import("./modals/ModalOpen"))
const ModalShortcuts = lazyModal(() => import("./modals/ModalShortcuts"))
const ModalDebug = lazyModal(() => import("./modals/ModalDebug"))

type ProjectionShortcut = "globe" | "mercator"

import {
  downloadGlyphsMetadata,
  downloadSpriteMetadata,
  type SpritePreview,
} from "../lib/metadata"
import style, { hasInvalidLayerIds, parseImportedStyle } from "../lib/style"
import { prepareImport } from "../lib/store/stylestore"
import { createStyleStore, type StyleStorage } from "../lib/store/style-store-factory"
import {
  type AppSideView,
  type SourceWithLayers,
  useEditorUiStore,
} from "../lib/store/editor-ui-store"
import { useActiveColorStore } from "../lib/store/active-color-store"
import LayerWatcher from "../lib/layerwatcher"
import tokens from "../config/tokens.json"
import isEqual from "lodash.isequal"
import {
  type MappedError,
  type OnStyleChangedOpts,
  type StyleSpecificationWithId,
} from "../lib/definitions"

// Buffer must be defined globally for @maplibre/maplibre-gl-style-spec validate() function to succeed.
globalThis.Buffer = buffer.Buffer

function setFetchAccessToken(url: string, mapStyle: StyleSpecification) {
  const matchesTilehosting = url.match(/\.tilehosting\.com/)
  const matchesMaptiler = url.match(/\.maptiler\.com/)
  const matchesThunderforest = url.match(/\.thunderforest\.com/)
  const matchesLocationIQ = url.match(/\.locationiq\.com/)
  if (matchesTilehosting || matchesMaptiler) {
    const accessToken = style.getAccessToken("openmaptiles", mapStyle, {
      allowFallback: true,
    })
    if (accessToken) {
      return url.replace("{key}", accessToken)
    }
  } else if (matchesThunderforest) {
    const accessToken = style.getAccessToken("thunderforest", mapStyle, {
      allowFallback: true,
    })
    if (accessToken) {
      return url.replace("{key}", accessToken)
    }
  } else if (matchesLocationIQ) {
    const accessToken = style.getAccessToken("locationiq", mapStyle, {
      allowFallback: true,
    })
    if (accessToken) {
      return url.replace("{key}", accessToken)
    }
  } else {
    return url
  }
}

function updateRootSpec(
  spec: StyleSpecRoot,
  fieldName: "glyphs" | "sprite",
  newValues: StyleFieldSpec["values"],
): StyleSpecRoot {
  const existing = spec.$root[fieldName]
  return {
    ...spec,
    $root: {
      ...spec.$root,
      [fieldName]: {
        ...existing,
        values: newValues,
      },
    },
  }
}

type SpriteAtlas = {
  id: string
  icons?: string[]
  previews?: Record<string, SpritePreview>
  pending?: Promise<void>
}

type TileJsonMetadata = Pick<SourceWithLayers, "layers" | "fields">
type TileJsonRequest = {
  state:
    | { status: "new" }
    | { status: "loading"; pending: Promise<void> }
    | { status: "loaded"; metadata: TileJsonMetadata }
    | { status: "failed"; retryTimer?: ReturnType<typeof setTimeout> }
}
type SourceEntry = {
  definition: SourceSpecification
  request?: TileJsonRequest
  published?: { metadata?: TileJsonMetadata; failed: boolean; value: SourceWithLayers }
}

const TILE_JSON_RETRY_DELAY = 5000

const styleHashCache = new WeakMap<object, number>()

function getCachedStyleHash(mapStyle: StyleSpecification): number {
  const cached = styleHashCache.get(mapStyle)
  if (cached !== undefined) return cached
  const value = hash(JSON.stringify(mapStyle))
  styleHashCache.set(mapStyle, value)
  return value
}

const mapTools = [
  ["ai", "AI 配图", IconSparkles],
  ["pick", "点选要素改样式", IconPointer],
  ["notes", "地图批注", IconMessage],
  ["history", "历史", IconHistory],
] as const

type AppState = {
  mapTool: MapTool | "ai" | null
  assistantBusy?: boolean
  toolsOpen?: boolean
  editingMode?: "manual" | "tools"
  historyPreview?: StyleSpecificationWithId
  layerPreview?: StyleSpecificationWithId
  loaded: boolean
  mapStyle: StyleSpecificationWithId
  dirtyMapStyle?: StyleSpecificationWithId
  saveStatus: SaveStatus
  saveTime: string
}

export type WorkbenchHost = {
  toolsLabel: string
  onPrompt?(text: string, picked?: PickContext): void
  createStore: typeof createStyleStore
  save(style: StyleSpecificationWithId, map: Map | null): Promise<void>
  saved(): void
  request(url: string): RequestInit & { url: string }
  fonts(url: string): Promise<Record<string, string> | undefined>
  MapView: React.ComponentType<React.ComponentProps<typeof MapMaplibreGl>>
  actions(editor: App): React.ReactElement
  resources(editor: App, panel: React.ReactElement): React.ReactElement
  assistant(editor: App): React.ReactElement
  loadError(editor: App): React.ReactElement
}

type AppProps = {
  shortcutRoot?: HTMLElement
  host?: WorkbenchHost
  initialStyle?: StyleSpecification
  confirm(options: ConfirmOptions): Promise<boolean>
}

export class App extends React.Component<AppProps, AppState> {
  private readonly renamedLayers = new WeakMap<LayerSpecification, LayerSpecification>()
  private readonly ai = createCartographySession()
  draftRevision = 0
  revisionStore: RevisionStore<StyleSpecificationWithId>
  styleStore: StyleStorage | null = null
  layerWatcher: LayerWatcher
  private sourceInputs?: Pick<StyleSpecification, "sources" | "metadata">
  private sourceEntries = new globalThis.Map<string, SourceEntry>()
  private resources = new MapResources(url => this.tileJsonRequests.has(url))
  private tileJsonRequests = new globalThis.Map<string, TileJsonRequest>()
  draftSaveTimer: ReturnType<typeof setTimeout> | null = null
  pendingDraft: StyleSpecificationWithId | null = null
  private validatedDraft?: StyleSpecificationWithId
  private pendingValidation?: "valid" | "invalid"
  urlStateTimer: ReturnType<typeof setTimeout> | null = null
  fontsRequest = 0
  private spriteAtlases = new globalThis.Map<string, SpriteAtlas>()
  isUnmounted = false
  uiUnsubscribe?: () => void
  mapInstance: Map | OpenLayersCamera | null = null
  saving = false
  private writeSequence = 0
  private saveWarning?: string[]
  savedStyle: StyleSpecificationWithId | null = null
  unsavedCache: {
    mapStyle: StyleSpecificationWithId
    savedStyle: StyleSpecificationWithId | null
    result: boolean
  } | null = null
  private isStyleUnsaved(mapStyle: StyleSpecificationWithId): boolean {
    if (mapStyle === this.savedStyle) return false
    if (
      this.unsavedCache &&
      this.unsavedCache.mapStyle === mapStyle &&
      this.unsavedCache.savedStyle === this.savedStyle
    ) {
      return this.unsavedCache.result
    }
    const result = !isEqual(mapStyle, this.savedStyle)
    this.unsavedCache = {
      mapStyle,
      savedStyle: this.savedStyle,
      result,
    }
    return result
  }
  hasUnsavedChanges = () => this.isStyleUnsaved(this.state.mapStyle)
  leaving = false
  handleBeforeUnload = (event: BeforeUnloadEvent) => {
    this.flushPendingDraft()
    if (this.leaving) {
      this.leaving = false
      return
    }
    if (
      this.hasUnsavedChanges() ||
      useEditorUiStore.getState().remoteSaving ||
      Object.keys(useEditorUiStore.getState().draftErrors).length
    ) {
      event.preventDefault()
      event.returnValue = ""
    }
  }

  constructor(props: AppProps) {
    super(props)

    this.revisionStore = new RevisionStore<StyleSpecificationWithId>()

    this.state = {
      mapTool: null,
      loaded: false,
      mapStyle: style.emptyStyle,
      saveStatus: "idle",
      saveTime: "",
    }

    this.layerWatcher = new LayerWatcher({
      onGeometryTypesChange: (geometryTypes) => useEditorUiStore.setState({ geometryTypes }),
      onVectorLayersChange: (v) => useEditorUiStore.getState().setVectorLayers(v),
    })
  }

  handleStyleNameChange = (name: string) => {
    const updatedStyle = style.ensureStyleValidity({
      ...this.state.mapStyle,
      name: name,
    })
    this.onStyleChanged(updatedStyle, {
      updateLocation: false,
    })
  }

  private getActiveMap() {
    const map = this.mapInstance
    if (!map || ("getCamera" in map) !== (this._getRenderer() === "ol")) return null
    return map
  }

  getMapLibreMap = () => {
    const map = this.getActiveMap()
    return map && !("getCamera" in map) ? map : null
  }

  getCurrentCamera() {
    const map = this.getActiveMap()
    if (!map) return
    if ("getCamera" in map) return map.getCamera()
    const { lng, lat } = map.getCenter()
    return {
      center: [lng, lat] as [number, number],
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      pitch: map.getPitch(),
    }
  }

  applyCurrentView = () => {
    const camera = this.getCurrentCamera()
    if (camera) this.onStyleChanged({ ...this.state.mapStyle, ...camera })
  }

  private showSaveWarning(messages: string[]) {
    this.saveWarning = messages
    useEditorUiStore.getState().setInfos(messages)
    this.setState({ saveStatus: "error" })
  }

  private clearSaveWarning() {
    const ui = useEditorUiStore.getState()
    if (ui.infos === this.saveWarning) ui.setInfos([])
    this.saveWarning = undefined
  }

  private get pickingPreview() {
    return this.state.mapTool === "pick" && !!this.state.layerPreview
  }

  handleSaveStyle = async () => {
    const ui = useEditorUiStore.getState()
    if (!this.styleStore || this.saving || this.state.historyPreview || this.pickingPreview || this.state.assistantBusy || ui.remoteSaving || ui.loadFailed) return
    const snapshot = Object.assign(cloneDeep(this.state.mapStyle), this.getCurrentCamera())
    const errors = validateStyleMin(snapshot)
      .map((error) => error.message)
      .concat(Object.values(ui.draftErrors).flat())
    if (errors.length) {
      this.showSaveWarning([i18n.t("Fix validation errors before saving."), ...errors])
      return
    }
    // Keep the current camera in the draft and in undo history.
    if (!isEqual(snapshot, this.getDesignSnapshot().style))
      this.onStyleChanged(snapshot, { save: false })
    ui.setRemoteSaving(true)
    this.saving = true
    this.validatedDraft = snapshot
    this.setState({ saveStatus: "saving", mapStyle: snapshot })
    if (this.draftSaveTimer !== null) {
      globalThis.clearTimeout(this.draftSaveTimer)
      this.draftSaveTimer = null
    }
    const hadPendingDraft = this.pendingDraft !== null
    this.pendingDraft = null
    const revision = this.draftRevision
    const write = ++this.writeSequence
    try {
      if (this.props.host) await this.props.host.save(snapshot, this.getMapLibreMap())
      else await this.styleStore.save(snapshot, "valid")
      if (this.isUnmounted) return
      this.savedStyle = snapshot
      if (revision === this.draftRevision) this.props.host?.saved()
      if (write !== this.writeSequence) return
      this.clearSaveWarning()
      this.setState(
        {
          saveStatus: revision === this.draftRevision ? "success" : "idle",
          saveTime: new Date().toLocaleString(),
        },
        this.setStateInUrl,
      )
    } catch (error) {
      if (this.isUnmounted || write !== this.writeSequence) return
      if ((this.props.host || hadPendingDraft) && revision === this.draftRevision) this.saveStyle(snapshot)
      this.showSaveWarning([
        i18n.t("Save failed. Please retry."),
        error instanceof Error ? error.message : String(error),
      ])
    } finally {
      this.saving = false
      ui.setRemoteSaving(false)
    }
  }

  private openAI = (text = "", picked?: PickContext, settings = false) => {
    if (this.props.host) {
      this.props.host.onPrompt?.(text, picked)
      this.setState({ toolsOpen: true, editingMode: "tools", mapTool: null, layerPreview: undefined, historyPreview: undefined })
      return
    }
    this.ai.setState(({ prompt }) => ({
      prompt: [prompt, text].filter(Boolean).join("\n"),
      picked,
      settings,
    }))
    this.setMapTool("ai")
  }

  private setAssistantBusy = (assistantBusy: boolean) => this.setState({ assistantBusy })

  setMapTool = (mapTool: MapTool | "ai" | null) => {
    if (mapTool) this.setMapState("map")
    this.setState({ mapTool, historyPreview: undefined, layerPreview: undefined,
      toolsOpen: false, editingMode: "manual", assistantBusy: false })
  }

  toggleInspect = () => {
    if (this.state.mapTool) this.setMapTool(null)
    this.setMapState(useEditorUiStore.getState().mapState === "inspect" ? "map" : "inspect")
  }

  setSideView = (view: AppSideView) => {
    if (this.state.mapTool) this.setMapTool(null)
    useEditorUiStore.getState().setActiveSideView(view)
    if (view !== "layers" && this.state.layerPreview) this.setState({ layerPreview: undefined })
    this.setStateInUrl()
  }

  toggleModal = (modalName: ModalTypes) => {
    useEditorUiStore.getState().toggleModal(modalName)
  }

  handleExport = () => {
    this.toggleModal("export")
  }

  getKeyboardShortcuts = () => {
    const shortcuts = [
      {
        key: "?",
        handler: () => {
          this.toggleModal("shortcuts")
        },
      },
      {
        key: "o",
        handler: () => {
          this.toggleModal("open")
        },
      },
      {
        key: "e",
        handler: () => {
          this.toggleModal("export")
        },
      },
      {
        key: "d",
        handler: () => {
          this.setSideView("sources")
        },
      },
      {
        key: "i",
        handler: () => {
          if (this._getRenderer() === "mlgljs") this.toggleInspect()
        },
      },
      {
        key: "m",
        handler: () => {
          const canvas = this.getMapLibreMap()?.getCanvas()
          canvas?.focus()
        },
      },
      {
        key: "!",
        handler: () => {
          this.toggleModal("debug")
        },
      },
    ] as const

    return shortcuts
  }

  private ownsShortcut(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing) return false
    const root = this.props.shortcutRoot
    if (!root) return true
    const owner = e.composedPath().find((node): node is HTMLElement =>
      node instanceof HTMLElement && node.matches("[data-workbench-root], [data-workbench-dialog]"),
    )
    return owner === root || (e.type === "keyup" && !!root.dataset.workbenchRoot &&
      owner?.dataset.workbenchDialog === root.dataset.workbenchRoot)
  }

  handleShortcutKeyUp = (e: KeyboardEvent) => {
    if (!this.ownsShortcut(e)) return
    if (e.key === "Escape") {
      // A popup may already have closed and restored focus since keydown.
      if (this.state.mapTool) return
      if (!(e.target instanceof HTMLElement) ||
          e.target.closest('[role="dialog"], [aria-haspopup], [data-slot="popover-content"]')) return
      if (this.props.shortcutRoot) this.props.shortcutRoot.focus({ preventScroll: true })
      else e.target.blur()
      return
    }

    if (
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      (e.shiftKey && e.key.toLowerCase() === "d") || // Shift+D belongs to ThemeProvider.
      (e.target as HTMLElement)?.closest?.(
        "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]",
      )
    )
      return

    if (
      useEditorUiStore.getState().isOpen.shortcuts ||
      document.activeElement === document.body ||
      document.activeElement === this.props.shortcutRoot ||
      document.activeElement === this.getMapLibreMap()?.getCanvas()
    ) {
      const shortcut = this.getKeyboardShortcuts().find((shortcut) => {
        return shortcut.key === e.key.toLowerCase()
      })

      if (shortcut) {
        if (shortcut.key !== "?") this.setModal("shortcuts", false)
        shortcut.handler()
      }
    }
  }

  handleKeyPress = (e: KeyboardEvent) => {
    // Keep window bubble ordering so overlays get the first chance to consume Escape.
    if (!this.ownsShortcut(e)) return
    const escape = e.key === "Escape" && this.state.mapTool
    const key = e.key?.toLowerCase() || (e.keyCode === 90 ? "z" : e.keyCode === 89 ? "y" : "")
    if (!escape && (e.altKey || !(e.ctrlKey || e.metaKey) || (key !== "z" && key !== "y"))) return
    const overlay = '[role="dialog"], [role="listbox"], [role="menu"], [data-slot="select-content"], [data-slot="popover-content"]'
    if (e.composedPath().some(node => node instanceof Element && node.matches(overlay))) return
    const root = this.props.shortcutRoot ?? document
    if (root.querySelector('[aria-haspopup][aria-expanded="true"], [role="dialog"][data-open]')) return
    if (escape) {
      if (e.repeat) return
      e.preventDefault()
      this.setMapTool(null)
      return
    }
    if ((e.target as HTMLElement)?.closest?.(
      "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]",
    )) return
    e.preventDefault()
    if (key === "y" || e.shiftKey) this.onRedo()
    else this.onUndo()
  }

  componentDidMount() {
    this.isUnmounted = false
    return this.initializeStyleStore()
  }

  private async initializeStyleStore() {
    const store = await (this.props.host?.createStore ?? createStyleStore)(
      (mapStyle, opts) => {
        if (!this.isUnmounted) this.onStyleChanged(mapStyle, opts)
      },
      async (options) =>
        !this.isUnmounted && (await this.props.confirm(options)) && !this.isUnmounted,
      this.props.initialStyle,
    )
    if (this.isUnmounted) {
      store.dispose?.()
      return
    }
    this.styleStore = store
    this.setState({ loaded: true })
    window.addEventListener("beforeunload", this.handleBeforeUnload)
    window.addEventListener("keydown", this.handleKeyPress)
    document.body.addEventListener("keyup", this.handleShortcutKeyUp)
    this.uiUnsubscribe = useEditorUiStore.subscribe((next, prev) => {
      const shouldRender =
        next.selectedLayerIndex !== prev.selectedLayerIndex ||
        next.activeSideView !== prev.activeSideView ||
        next.mapState !== prev.mapState ||
        next.isOpen !== prev.isOpen ||
        next.sources !== prev.sources ||
        next.errors !== prev.errors ||
        next.spec !== prev.spec ||
        next.fileHandle !== prev.fileHandle ||
        next.remoteSaving !== prev.remoteSaving ||
        next.loadFailed !== prev.loadFailed ||
        (next.draftErrors !== prev.draftErrors &&
          Boolean(Object.keys(next.draftErrors).length) !== Boolean(Object.keys(prev.draftErrors).length)) ||
        next.maplibreGlDebugOptions !== prev.maplibreGlDebugOptions ||
        next.openlayersDebugOptions !== prev.openlayersDebugOptions ||
        (next.isOpen.debug && next.mapView !== prev.mapView)
      if (shouldRender && !this.isUnmounted) this.forceUpdate()
    })
  }

  componentWillUnmount() {
    this.isUnmounted = true
    this.mapInstance = null
    window.removeEventListener("beforeunload", this.handleBeforeUnload)
    window.removeEventListener("keydown", this.handleKeyPress)
    document.body.removeEventListener("keyup", this.handleShortcutKeyUp)
    this.uiUnsubscribe?.()
    this.layerWatcher.dispose()
    this.flushPendingDraft()
    this.styleStore?.dispose?.()
    if (this.urlStateTimer !== null) {
      globalThis.clearTimeout(this.urlStateTimer)
      this.urlStateTimer = null
    }
    for (const request of this.tileJsonRequests.values()) {
      if (request.state.status === "failed") clearTimeout(request.state.retryTimer)
    }
    this.resources.clear()
    this.tileJsonRequests.clear()
    this.sourceEntries.clear()
    this.sourceInputs = undefined
    this.spriteAtlases.clear()
  }

  flushPendingDraft = async () => {
    if (this.draftSaveTimer !== null) {
      globalThis.clearTimeout(this.draftSaveTimer)
      this.draftSaveTimer = null
    }
    if (!this.pendingDraft) return
    const snapshot = this.pendingDraft
    this.pendingDraft = null
    const write = this.props.host ? this.writeSequence : ++this.writeSequence
    try {
      await this.styleStore?.save(snapshot, this.pendingValidation)
      if (this.props.host) return
      if (this.isUnmounted || write !== this.writeSequence || this.state.mapStyle.id !== snapshot.id) return
      if (this.state.saveStatus === "saving" || this.state.saveStatus === "error") {
        this.clearSaveWarning()
        this.setState({ saveStatus: this.hasUnsavedChanges() ? "idle" : "success" })
      }
    } catch (error) {
      if (this.isUnmounted || write !== this.writeSequence || this.state.mapStyle.id !== snapshot.id) return
      this.showSaveWarning([i18n.t("Draft could not be saved. Export your changes."), String(error)])
    }
  }

  scheduleSetStateInUrl = () => {
    if (this.urlStateTimer !== null) {
      globalThis.clearTimeout(this.urlStateTimer)
    }
    this.urlStateTimer = globalThis.setTimeout(() => {
      this.urlStateTimer = null
      if (!this.isUnmounted) {
        this.setStateInUrl()
      }
    }, 150)
  }

  saveStyle(snapshotStyle: StyleSpecificationWithId, validation?: "valid" | "invalid") {
    this.pendingValidation = validation
    this.pendingDraft = snapshotStyle
    if (this.draftSaveTimer !== null) {
      globalThis.clearTimeout(this.draftSaveTimer)
    }
    this.draftSaveTimer = globalThis.setTimeout(() => {
      this.flushPendingDraft()
    }, 250)
  }

  async updateFonts(urlTemplate: string) {
    const request = ++this.fontsRequest
    useEditorUiStore.setState(({ spec }) => ({
      fontNames: {},
      spec: updateRootSpec(spec, "glyphs", []),
    }))
    const metadata = (this.state.mapStyle.metadata ?? {}) as Record<string, unknown>
    const accessToken =
      typeof metadata["maputnik:openmaptiles_access_token"] === "string"
        ? metadata["maputnik:openmaptiles_access_token"]
        : tokens.openmaptiles
    const glyphUrl =
      typeof urlTemplate === "string" ? urlTemplate.replace("{key}", accessToken) : urlTemplate
    try {
      const labels = await this.props.host?.fonts(glyphUrl)
      if (this.isUnmounted || request !== this.fontsRequest) return
      const fonts = labels ? Object.keys(labels) : await downloadGlyphsMetadata(glyphUrl, this.resources)
      if (this.isUnmounted || request !== this.fontsRequest) return
      if (labels) useEditorUiStore.setState({ fontNames: labels })
      const uiState = useEditorUiStore.getState()
      uiState.setSpec(updateRootSpec(uiState.spec, "glyphs", fonts))
    } catch (error) {
      if (this.isUnmounted || request !== this.fontsRequest) return
      const ui = useEditorUiStore.getState()
      ui.setSpec(updateRootSpec(ui.spec, "glyphs", []))
      ui.setInfos([i18n.t("Style resources could not be loaded."), String(error)])
    }
  }

  private publishIcons() {
    if (this.isUnmounted) return
    const previews = Object.fromEntries(
      Array.from(this.spriteAtlases.values()).flatMap(({ previews }) =>
        Object.entries(previews ?? {}),
      ),
    )
    const spriteSources = Array.from(this.spriteAtlases.values(), ({ id, icons }) => ({
      id, icons: icons ?? [],
    }))
    const icons = [...new Set(spriteSources.flatMap(source => source.icons))]
    const state = useEditorUiStore.getState()
    if (
      state.spec.$root.sprite?.values &&
      isEqual(state.spec.$root.sprite.values, icons) &&
      isEqual(state.spriteSources, spriteSources) &&
      Object.keys(state.spritePreviews).length === Object.keys(previews).length &&
      Object.entries(previews).every(([key, value]) => state.spritePreviews[key] === value)
    ) {
      return
    }
    useEditorUiStore.setState({
      spriteSources,
      spritePreviews: previews,
      spec: updateRootSpec(state.spec, "sprite", icons),
    })
  }

  async updateIcons(sprite: StyleSpecification["sprite"]) {
    const sprites =
      typeof sprite === "string" ? [{ id: "default", url: sprite }] : Array.isArray(sprite) ? sprite : []
    const activeAtlases = new globalThis.Map<string, SpriteAtlas>()
    for (const entry of sprites) {
      if (!entry || typeof entry.id !== "string" || typeof entry.url !== "string" || !entry.url) {
        continue
      }
      const key = JSON.stringify([entry.id, entry.url])
      if (activeAtlases.has(key)) continue
      const existing = this.spriteAtlases.get(key)
      if (existing) {
        activeAtlases.set(key, existing)
        continue
      }

      const atlas: SpriteAtlas = { id: entry.id }
      atlas.pending = downloadSpriteMetadata([entry], (previews) => {
        atlas.previews = previews
      }, this.props.host?.request, this.resources)
        .then(
          (icons) => {
            atlas.icons = icons
            if (this.spriteAtlases.get(key) === atlas) this.publishIcons()
          },
          (error: unknown) => {
            if (this.isUnmounted || this.spriteAtlases.get(key) !== atlas) return
            useEditorUiStore
              .getState()
              .setInfos([i18n.t("Style resources could not be loaded."), String(error)])
          },
        )
        .finally(() => {
          atlas.pending = undefined
        })
      activeAtlases.set(key, atlas)
    }
    this.spriteAtlases = activeAtlases
    this.publishIcons()
    await Promise.all(Array.from(activeAtlases.values(), (atlas) => atlas.pending))
  }

  onChangeMetadataProperty = (property: string, value: unknown) => {
    // If we're changing renderer reset the map state.
    if (
      property === "maputnik:renderer" &&
      value !== get(this.state.mapStyle, ["metadata", "maputnik:renderer"], "mlgljs")
    ) {
      useEditorUiStore.getState().setMapState("map")
    }

    const existingMetadata =
      this.state.mapStyle.metadata && typeof this.state.mapStyle.metadata === "object"
        ? (this.state.mapStyle.metadata as Record<string, unknown>)
        : {}

    const changedStyle = {
      ...this.state.mapStyle,
      metadata: {
        ...existingMetadata,
        [property]: value,
      },
    }

    this.onStyleChanged(changedStyle)
  }

  // InputJson only emits a full document after validateStyleMin succeeds.
  private onValidatedJsonChange = (value: StyleSpecificationWithId) => {
    this.onStyleChanged(value, { validatedStyle: value })
  }

  onStyleChanged = (
    newStyle: StyleSpecificationWithId,
    opts: OnStyleChangedOpts & {
      restoreHistory?: boolean
      validatedStyle?: StyleSpecificationWithId
      editedLayerIndex?: number
    } = {},
  ): void => {
    if (this.state.historyPreview && !opts.restoreHistory && !opts.initialLoad) return
    if (
      !newStyle ||
      typeof newStyle !== "object" ||
      !Array.isArray(newStyle.layers) ||
      newStyle.layers.some((layer) => !layer || typeof layer.id !== "string") ||
      !newStyle.sources ||
      typeof newStyle.sources !== "object" ||
      Array.isArray(newStyle.sources)
    ) {
      useEditorUiStore
        .getState()
        .setInfos([i18n.t("A style must contain a sources object and a layers array.")])
      return
    }
    if (hasInvalidLayerIds(newStyle.layers)) {
      useEditorUiStore.getState().setInfos([i18n.t("Names must be non-empty and unique.")])
      return
    }
    if (opts.initialLoad || newStyle.id !== this.state.mapStyle.id) {
      this.ai.setState({ ...emptyConversation, histories: new globalThis.Map(), settings: false })
      if (this.state.mapTool === "ai") this.setMapTool(null)
    }
    this.draftRevision++
    const submittedStyle = newStyle
    newStyle = style.ensureStyleValidity(opts.initialLoad ? cloneDeep(newStyle) : newStyle)
    opts = {
      save: true,
      addRevision: true,
      initialLoad: false,
      ...opts,
    }

    // For the style object, find the urls that has "{key}" and insert the correct API keys
    // Without this, going from e.g. MapTiler to OpenLayers and back will lose the maptlier key.
    const nextGlyphs =
      newStyle.glyphs && typeof newStyle.glyphs === "string"
        ? setFetchAccessToken(newStyle.glyphs, newStyle)
        : newStyle.glyphs
    let nextSprite = newStyle.sprite
    if (typeof nextSprite === "string") {
      nextSprite = setFetchAccessToken(nextSprite, newStyle) ?? nextSprite
    } else if (Array.isArray(nextSprite)) {
      const sprites = nextSprite
      for (const [index, entry] of sprites.entries()) {
        if (!entry || typeof entry.url !== "string") continue
        const url = setFetchAccessToken(entry.url, newStyle) ?? entry.url
        if (url !== entry.url) {
          if (nextSprite === sprites) nextSprite = sprites.slice()
          nextSprite[index] = { ...entry, url }
        }
      }
      if (isEqual(nextSprite, this.state.mapStyle.sprite)) nextSprite = this.state.mapStyle.sprite
    }
    let nextSources = newStyle.sources
    for (const [sourceId, source] of Object.entries(newStyle.sources)) {
      if (
        source &&
        typeof source === "object" &&
        "url" in source &&
        typeof source.url === "string"
      ) {
        const resolvedUrl = setFetchAccessToken(source.url, newStyle)
        if (resolvedUrl && resolvedUrl !== source.url) {
          if (nextSources === newStyle.sources) nextSources = { ...newStyle.sources }
          nextSources[sourceId] = { ...source, url: resolvedUrl }
        }
      }
    }
    if (
      nextGlyphs !== newStyle.glyphs ||
      nextSprite !== newStyle.sprite ||
      nextSources !== newStyle.sources
    ) {
      newStyle = {
        ...newStyle,
        glyphs: nextGlyphs,
        sprite: nextSprite,
        sources: nextSources,
      }
    }

    if (!opts.initialLoad) this.reconcileLayerSelection(newStyle)
    if (opts.initialLoad) {
      this.savedStyle = cloneDeep(newStyle)
      this.getInitialStateFromUrl(newStyle)
    }

    // Normalization (including URL resolution) can change the submitted document.
    const previousValid = this.validatedDraft === this.state.mapStyle
    const errors: ValidationError[] = newStyle === opts.validatedStyle
      ? []
      : previousValid && opts.editedLayerIndex !== undefined && newStyle === submittedStyle
        ? validateLayerEdit(this.state.mapStyle, newStyle, opts.editedLayerIndex)
        : validateStyleMin(newStyle)
    this.validatedDraft = errors.length ? undefined : newStyle
    const mappedErrors: MappedError[] = errors.map((error) => {
      // Special case: Invalid source
      const invalidSourceMatch = error.message.match(/layers\[(\d+)\]: (source "(?:.*)" not found)/)
      if (invalidSourceMatch) {
        const [, index, message] = invalidSourceMatch
        return {
          message: error.message,
          parsed: {
            type: "layer",
            data: {
              index: parseInt(index, 10),
              key: "source",
              message,
            },
          },
        }
      }

      const layerMatch = error.message.match(/layers\[(\d+)\]\.(?:(\S+)\.)?(\S+): (.*)/)
      if (layerMatch) {
        const [, index, group, property, message] = layerMatch
        const key = group && property ? [group, property].join(".") : property
        return {
          message: error.message,
          parsed: {
            type: "layer",
            data: {
              index: parseInt(index, 10),
              key,
              message,
            },
          },
        }
      } else {
        return {
          message: error.message,
        }
      }
    })

    // Keep the last valid preview while preserving every invalid value for correction.
    const dirtyMapStyle = errors.length
      ? (this.state.dirtyMapStyle ??
        (!previousValid && validateStyleMin(this.state.mapStyle).length ? style.emptyStyle : this.state.mapStyle))
      : undefined

    if (newStyle["font-faces"] !== this.state.mapStyle["font-faces"]) {
      useEditorUiStore.setState({ customFonts: Object.keys(newStyle["font-faces"] ?? {}) })
    }
    if (newStyle.glyphs !== this.state.mapStyle.glyphs) {
      this.updateFonts(newStyle.glyphs as string)
    }
    if (newStyle.sprite !== this.state.mapStyle.sprite) {
      this.updateIcons(newStyle.sprite)
    }

    if (opts.addRevision) {
      this.revisionStore.addRevision(newStyle)
    }
    if (opts.save) {
      this.saveStyle(newStyle, errors.length ? "invalid" : "valid")
    }

    const prevErrors = useEditorUiStore.getState().errors
    if (
      prevErrors.length !== mappedErrors.length ||
      (mappedErrors.length > 0 && !isEqual(prevErrors, mappedErrors))
    ) {
      useEditorUiStore.getState().setErrors(mappedErrors)
    }
    this.setState(
      {
        mapStyle: newStyle,
        dirtyMapStyle: dirtyMapStyle,
        layerPreview: undefined,
        saveStatus: useEditorUiStore.getState().loadFailed
          ? "error"
          : this.saving
            ? "saving"
            : !this.isStyleUnsaved(newStyle)
              ? "success"
              : "idle",
      },
      () => {
        // An open picker holds a local color draft. Resync it after undo/redo commits.
        if (opts.addRevision === false) useActiveColorStore.getState().clearActiveColor()
        this.scheduleFetchSources()
        this.scheduleSetStateInUrl()
      },
    )
  }

  onUndo = () => {
    if (this.state.historyPreview || this.state.assistantBusy) return
    const activeStyle = this.revisionStore.undo()
    if (activeStyle) this.onStyleChanged(activeStyle, { addRevision: false })
  }

  getDesignSnapshot = () => ({
    style: this.revisionStore.current ?? this.state.mapStyle,
    revision: this.draftRevision,
  })

  assertCartographyRevision = (expectedRevision: unknown, restoring = false) => {
    const ui = useEditorUiStore.getState()
    if (
      this.isUnmounted ||
      !this.state.loaded ||
      (!this.state.mapTool && !this.state.toolsOpen) ||
      (this.state.historyPreview && !restoring) ||
      ui.remoteSaving ||
      ui.loadFailed ||
      ui.errors.length ||
      Object.keys(ui.draftErrors).length
    )
      throw new Error("AI_EDITOR_NOT_READY：请等待加载、保存完成或修正样式错误")
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision !== this.draftRevision)
      throw new Error("AI_REVISION_CONFLICT：草稿已经变化，请重新读取当前图层后修改")
  }

  applyCartography = async (args: Record<string, unknown>) => {
    this.assertCartographyRevision(args.expectedRevision)
    if (
      typeof args.intentSummary !== "string" ||
      !args.intentSummary.trim() ||
      args.intentSummary.length > 500
    )
      throw new Error("AI_INVALID_INPUT：缺少修改说明")
    const { applyAIStyle } = await import("../lib/ai-style").catch((cause) => {
      throw new Error(i18n.t("Could not load the style editor. Please retry."), { cause })
    })
    this.assertCartographyRevision(args.expectedRevision)
    if (args.signal instanceof AbortSignal) args.signal.throwIfAborted()
    const current = this.getDesignSnapshot().style
    const result = applyAIStyle(current, args.transaction)
    if (result.changed) this.onStyleChanged(result.style, { validatedStyle: result.style })
    return {
      draftRevision: this.draftRevision,
      changedLayers: result.changedLayers,
      changed: result.changed,
      saved: false,
    }
  }

  replaceCartography = async (
    value: StyleSpecificationWithId,
    expectedRevision: number,
    restoring = false,
  ) => {
    // Reuse the same revision/readiness guard before accepting a manual code edit or restore.
    this.assertCartographyRevision(expectedRevision, restoring)
    if (validateStyleMin(value).length || JSON.stringify(value).length > 4 * 1024 * 1024)
      throw new Error("AI_STYLE_INVALID：样式未通过校验")
    if (this.draftRevision !== expectedRevision) throw new Error("AI_REVISION_CONFLICT")
    this.onStyleChanged(
      { ...value, id: this.getDesignSnapshot().style.id },
      { restoreHistory: restoring },
    )
    this.setState({ historyPreview: undefined })
  }

  onRedo = () => {
    if (this.state.historyPreview || this.state.assistantBusy) return
    const activeStyle = this.revisionStore.redo()
    if (activeStyle) this.onStyleChanged(activeStyle, { addRevision: false })
  }

  private reconcileLayerSelection(next: StyleSpecificationWithId) {
    const ui = useEditorUiStore.getState()
    const index = ui.selectedLayerIndex
    if (index === null) return
    const current = this.state.mapStyle.layers[index]
    if (!current || next.id !== this.state.mapStyle.id) {
      ui.clearSelectedLayer()
      return
    }
    const samePosition = next.layers[index]
    if (samePosition === current) return
    if (samePosition && (
      this.renamedLayers.get(samePosition) === current ||
      this.renamedLayers.get(current) === samePosition
    )) {
      ui.setSelectedLayer(index, samePosition.id)
      return
    }
    let match = next.layers.indexOf(current)
    if (match < 0) match = next.layers.findIndex(layer => layer.id === current.id)
    if (match < 0) ui.clearSelectedLayer()
    else if (match !== index) ui.setSelectedLayer(match, current.id)
  }

  onLayerFile = (index: number, name?: string) => {
    const { layers, metadata } = this.state.mapStyle
    const next = fileIntoFolder(layers, readFolders(metadata, layers), index, name)
    this.onLayersChange(next.layers, next.folders)
  }

  onMoveLayer = (move: { oldIndex: number; newIndex: number }) => {
    let { oldIndex, newIndex } = move
    let layers = this.state.mapStyle.layers
    oldIndex = clamp(oldIndex, 0, layers.length - 1)
    newIndex = clamp(newIndex, 0, layers.length - 1)
    if (oldIndex === newIndex) return

    const folders = readFolders(this.state.mapStyle.metadata, this.state.mapStyle.layers)
    if (folders.length) {
      const next = dropLayer(layers, folders, oldIndex, newIndex, newIndex > oldIndex)
      if (next) this.onLayersChange(next.layers, next.folders)
      return
    }
    layers = layers.slice(0)
    arrayMoveMutable(layers, oldIndex, newIndex)
    this.onLayersChange(layers)
  }

  onLayersChange = (changedLayers: LayerSpecification[], folders?: Folder[]) => {
    const changedStyle = {
      ...this.state.mapStyle,
      layers: changedLayers,
    }
    if (folders) {
      const metadata = { ...(changedStyle.metadata as Record<string, unknown>) }
      // An explicit empty list keeps dissolved imported groups from reappearing.
      metadata[folderKey] = folders
      changedStyle.metadata = metadata
    }
    this.onStyleChanged(changedStyle)
  }

  private updateFolderMember(id: string, replacements: string[]) {
    const folders = readFolders(this.state.mapStyle.metadata, this.state.mapStyle.layers)
    if (!folders.some(folder => folder.ids.includes(id))) return
    const replace = (old: string) => old === id ? replacements : [old]
    return folders.map(folder => ({
      ...folder,
      ids: folder.ids.flatMap(replace),
      restore: folder.restore?.flatMap(replace),
    }))
  }

  onLayerDestroy = (index: number) => {
    if (this.state.historyPreview || this.state.assistantBusy) return
    const ui = useEditorUiStore.getState()
    if (ui.selectedLayerIndex === index) ui.clearSelectedLayer()
    const layers = this.state.mapStyle.layers
    const remainingLayers = layers.slice(0)
    remainingLayers.splice(index, 1)
    this.onLayersChange(remainingLayers, this.updateFolderMember(layers[index].id, []))
  }

  onLayerCopy = (index: number) => {
    const layers = this.state.mapStyle.layers
    const changedLayers = layers.slice(0)

    const clonedLayer = cloneDeep(changedLayers[index])
    const names = new Set(layers.map(layer => layer.id))
    const base = clonedLayer.id + "-copy"
    clonedLayer.id = base
    for (let i = 2; names.has(clonedLayer.id); i++) clonedLayer.id = `${base}-${i}`
    changedLayers.splice(index + 1, 0, clonedLayer)
    const id = layers[index].id
    this.onLayersChange(changedLayers, this.updateFolderMember(id, [id, clonedLayer.id]))
  }

  onLayerVisibilityToggle = (index: number) => {
    const layers = this.state.mapStyle.layers
    const layer = { ...layers[index] }
    const changedLayout = "layout" in layer ? { ...layer.layout } : {}
    changedLayout.visibility = toggleVisibility(changedLayout.visibility)

    layer.layout = changedLayout
    this.onLayerChanged(index, layer)
  }

  onLayerIdChange = (index: number, _oldId: string, newId: string) => {
    this.onLayerChanged(index, { ...this.state.mapStyle.layers[index], id: newId })
  }

  onLayerPreview = (index: number, layer?: LayerSpecification) => {
    if (this.state.mapTool || useEditorUiStore.getState().selectedLayerIndex !== index) return
    this.previewLayer(index, layer)
  }

  onPickPreview = (revision: number, layer?: LayerSpecification) => {
    if (this.state.mapTool !== "pick" || revision !== this.draftRevision) return
    const index = layer ? this.state.mapStyle.layers.findIndex(item => item.id === layer.id) : -1
    this.previewLayer(index, layer)
  }

  private editorFolders = createEditorFolderSelector()

  private previewLayer(index: number, layer?: LayerSpecification) {
    const { mapStyle } = this.state
    if (!layer) {
      if (!this.state.layerPreview) return
      this.setState({ layerPreview: undefined })
      return
    }
    if (mapStyle.layers[index]?.id !== layer.id) return
    const layers = mapStyle.layers.slice()
    layers[index] = layer
    this.setState({ layerPreview: { ...mapStyle, layers } })
  }

  onLayerChanged = (index: number, layer: LayerSpecification) => {
    const changedLayers = this.state.mapStyle.layers.slice(0)
    const previous = changedLayers[index]
    if (!previous || isEqual(previous, layer)) return
    if (previous.id !== layer.id) this.renamedLayers.set(layer, previous)
    changedLayers[index] = layer

    if (previous.id === layer.id) {
      this.onStyleChanged({ ...this.state.mapStyle, layers: changedLayers }, { editedLayerIndex: index })
    } else {
      this.onLayersChange(changedLayers, this.updateFolderMember(previous.id, [layer.id]))
    }
  }

  setMapState = (newState: MapState) => {
    useEditorUiStore.getState().setMapState(newState)
    this.setStateInUrl()
  }

  setDefaultValues = (styleObj: StyleSpecificationWithId) => {
    const metadata =
      styleObj.metadata && typeof styleObj.metadata === "object"
        ? (styleObj.metadata as Record<string, unknown>)
        : {}
    if (metadata["maputnik:renderer"] === undefined) {
      const changedStyle = {
        ...styleObj,
        metadata: {
          ...metadata,
          "maputnik:renderer": "mlgljs",
        },
      }
      return changedStyle
    } else {
      return styleObj
    }
  }

  openStyle = (styleObj: StyleSpecificationWithId, fileHandle?: FileSystemFileHandle) => {
    const ui = useEditorUiStore.getState()
    try {
      styleObj = prepareImport(parseImportedStyle(styleObj), this.state.mapStyle.id)
    } catch (error) {
      ui.setInfos([i18n.t("Failed to open style. {{message}}", { message: String(error) })])
      return
    }
    this.ai.setState({ ...emptyConversation, histories: new globalThis.Map(), settings: false })
    if (this.state.mapTool === "ai") this.setMapTool(null)
    if (this.pendingDraft) void this.flushPendingDraft()
    ui.setFileHandle(fileHandle ?? null)
    ui.clearSelectedLayer()
    this.onStyleChanged(this.setDefaultValues(styleObj))
  }

  private syncSources(): boolean {
    const mapStyle = this.state.mapStyle
    if (
      mapStyle.sources === this.sourceInputs?.sources &&
      mapStyle.metadata === this.sourceInputs?.metadata
    ) {
      return false
    }
    this.sourceInputs = { sources: mapStyle.sources, metadata: mapStyle.metadata }

    const definitions = Object.entries(mapStyle.sources)
    const vectorDefinitions = this.replaceMapAccessTokens({
      version: mapStyle.version,
      metadata: mapStyle.metadata,
      sources: Object.fromEntries(definitions.filter(([, source]) => source?.type === "vector")),
      layers: [],
    }).sources
    const entries = new globalThis.Map<string, SourceEntry>()
    const requests = new globalThis.Map<string, TileJsonRequest>()
    for (const [id, definition] of definitions) {
      if (!definition || typeof definition !== "object") continue
      let request: TileJsonRequest | undefined
      const vectorDefinition = vectorDefinitions[id]
      if (
        vectorDefinition?.type === "vector" &&
        typeof vectorDefinition.url === "string" &&
        vectorDefinition.url
      ) {
        const url = setFetchAccessToken(vectorDefinition.url, mapStyle) ?? vectorDefinition.url
        request = requests.get(url) ?? this.tileJsonRequests.get(url) ?? { state: { status: "new" } }
        requests.set(url, request)
      }
      const previous = this.sourceEntries.get(id)
      entries.set(
        id,
        previous?.definition === definition && previous.request === request
          ? previous
          : { definition, request },
      )
    }
    for (const [url, { state }] of this.tileJsonRequests) {
      if (!requests.has(url) && state.status === "failed") clearTimeout(state.retryTimer)
    }
    this.sourceEntries = entries
    this.tileJsonRequests = requests
    this.layerWatcher.setSourceDefinitions(vectorDefinitions)
    this.publishSources()
    return true
  }

  private publishSources() {
    const next = Object.fromEntries(
      Array.from(this.sourceEntries, ([id, entry]) => {
        const state = entry.request?.state
        const metadata = state?.status === "loaded" ? state.metadata : undefined
        const failed = state?.status === "failed"
        if (
          !entry.published ||
          entry.published.metadata !== metadata ||
          entry.published.failed !== failed
        ) {
          entry.published = {
            metadata,
            failed,
            value: {
              ...entry.definition,
              layers: metadata?.layers ?? [],
              fields: metadata?.fields,
              metadataLoadFailed: failed,
            },
          }
        }
        return [id, entry.published.value]
      }),
    )
    const current = useEditorUiStore.getState()
    if (
      Object.keys(next).length !== Object.keys(current.sources).length ||
      Object.entries(next).some(([id, entry]) => current.sources[id] !== entry)
    ) {
      current.setSources(next)
    }
  }

  private loadTileJson(url: string, request: TileJsonRequest, allowRetry: boolean): Promise<void> {
    const wasFailed = request.state.status === "failed"
    if (request.state.status === "failed") clearTimeout(request.state.retryTimer)
    const pending = Promise.resolve().then(async () => {
      try {
        const resource = this.props.host?.request(url)
        const json: unknown = url.startsWith("pmtiles://")
          ? await new PMTiles(url.substring(10)).getTileJson("")
          : (await this.resources.get(resource?.url ?? url, false, resource)).data
        if (this.isUnmounted || this.tileJsonRequests.get(url) !== request) return
        const rawLayers =
          json && typeof json === "object" && "vector_layers" in json ? json.vector_layers : undefined
        const layers = Array.isArray(rawLayers)
          ? rawLayers.filter((layer) => layer && typeof layer.id === "string")
          : []
        request.state = {
          status: "loaded",
          metadata: {
            layers: layers.map((layer) => layer.id),
            fields: Object.fromEntries(
              layers.map((layer) => [layer.id, Object.keys(layer.fields ?? {})]),
            ),
          },
        }
      } catch (error) {
        if (this.isUnmounted || this.tileJsonRequests.get(url) !== request) return
        request.state = {
          status: "failed",
          retryTimer: allowRetry
            ? setTimeout(() => {
                if (!this.isUnmounted && this.tileJsonRequests.get(url) === request) {
                  void this.loadTileJson(url, request, false)
                }
              }, TILE_JSON_RETRY_DELAY)
            : undefined,
        }
        console.error("Failed to load source metadata", error)
      }
      this.publishSources()
    })
    request.state = { status: "loading", pending }
    if (wasFailed) this.publishSources()
    return pending
  }

  async fetchSources(retryFailed = true) {
    if (this.isUnmounted || (!this.syncSources() && !retryFailed)) return
    const pending: Promise<void>[] = []
    for (const [url, request] of this.tileJsonRequests) {
      const { state } = request
      if (state.status === "new" || (state.status === "failed" && retryFailed)) {
        pending.push(this.loadTileJson(url, request, true))
      } else if (state.status === "loading") {
        pending.push(state.pending)
      }
    }
    await Promise.all(pending)
  }

  scheduleFetchSources = () => {
    void this.fetchSources(false)
  }

  retrySourceMetadata = () => {
    void this.fetchSources()
  }

  _getRenderer() {
    const metadata =
      this.state.mapStyle.metadata && typeof this.state.mapStyle.metadata === "object"
        ? (this.state.mapStyle.metadata as Record<string, unknown>)
        : {}
    return typeof metadata["maputnik:renderer"] === "string" && metadata["maputnik:renderer"]
      ? metadata["maputnik:renderer"]
      : "mlgljs"
  }

  onMapChange = (mapView: {
    zoom: number
    center: {
      lng: number
      lat: number
    }
  }) => {
    useEditorUiStore.getState().setMapView(mapView)
  }

  onProjectionChange = (projectionType: ProjectionShortcut) => {
    const changedStyle = cloneDeep(this.state.mapStyle)
    changedStyle.projection = {
      ...changedStyle.projection,
      type: projectionType,
    }

    this.onStyleChanged(changedStyle)
  }

  replaceMapAccessTokens = (mapStyle: StyleSpecification) =>
    style.replaceAccessTokens(mapStyle, {
      allowFallback: true,
    })

  handleMapDataChange = (e: { map: Map | null }) => {
    if (!e.map || e.map !== this.getMapLibreMap()) return
    this.layerWatcher.analyzeMap(e.map)
  }

  handleMapLoaded = (map: Map | OpenLayersCamera) => {
    if (this.isUnmounted || ("getCamera" in map) !== (this._getRenderer() === "ol")) return
    this.mapInstance = map
    this.forceUpdate()
  }

  handleMapRemoved = (map: Map | OpenLayersCamera) => {
    if (this.mapInstance !== map) return
    this.layerWatcher.dispose()
    this.mapInstance = null
    if (!this.isUnmounted) this.forceUpdate()
  }

  mapRenderer() {
    const { mapStyle, dirtyMapStyle } = this.state
    const uiState = useEditorUiStore.getState()
    const displayedMapStyle = this.state.historyPreview || dirtyMapStyle || this.state.layerPreview || mapStyle

    const mapProps = {
      mapStyle: displayedMapStyle,
      replaceAccessTokens: this.replaceMapAccessTokens,
      onMapLoaded: this.handleMapLoaded,
      onMapRemoved: this.handleMapRemoved,
    }

    const renderer = this._getRenderer()
    const MapView = this.props.host?.MapView ?? MapMaplibreGl

    let mapElement

    // Check if OL code has been loaded?
    if (renderer === "ol") {
      mapElement = (
        <MapOpenLayers
          {...mapProps}
          onChange={this.onMapChange}
          debugToolbox={uiState.openlayersDebugOptions.debugToolbox}
          onLayerSelect={(layerId) => this.onLayerSelect(+layerId)}
        />
      )
    } else {
      mapElement = (
        <MapView
          {...mapProps}
          onDataChange={this.handleMapDataChange}
          onChange={this.onMapChange}
          options={uiState.maplibreGlDebugOptions}
          inspectModeEnabled={uiState.mapState === "inspect"}
          designMode={!!this.state.mapTool}
          onLayerSelect={this.onLayerSelect}
          projectionType={
            typeof displayedMapStyle.projection?.type === "string"
              ? displayedMapStyle.projection.type
              : undefined
          }
          onProjectionChange={this.onProjectionChange}
        />
      )
    }

    const filterName = uiState.mapState.startsWith("filter-")
      ? uiState.mapState.slice("filter-".length)
      : undefined
    const filterCssVar = filterName
      ? ({ "--map-filter": `url('#${filterName}')` } as React.CSSProperties)
      : undefined

    return (
      <div
        style={filterCssVar}
        className={`relative flex min-h-0 min-w-0 flex-1 bg-background${filterCssVar ? " map-filter-active" : ""}`}
        data-wd-key="maplibre:container"
      >
        {mapElement}
        {this.state.historyPreview && (
          <div className="absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap border border-border bg-popover px-2 py-1 text-body-sm shadow-map-float">
            <IconHistory className="size-4 text-primary" />
            只读预览 · 草稿 {this.revisionStore.revisions.indexOf(this.state.historyPreview) + 1}
            <Button size="xs" variant="secondary" onClick={() => this.setState({ historyPreview: undefined })}>返回当前</Button>
          </div>
        )}
      </div>
    )
  }

  setStateInUrl = () => {
    const { mapStyle } = this.state
    const { mapState, isOpen, selectedLayerIndex } = useEditorUiStore.getState()
    const url = new URL(location.href)
    const hashVal = getCachedStyleHash(mapStyle)
    url.searchParams.set("layer", `${hashVal}~${selectedLayerIndex}`)

    const openModals = Object.entries(isOpen)
      .map(([key, val]) => (val === true ? key : null))
      .filter((val) => val !== null)

    if (openModals.length > 0) {
      url.searchParams.set("modal", openModals.join(","))
    } else {
      url.searchParams.delete("modal")
    }

    if (mapState === "map") {
      url.searchParams.delete("view")
    } else if (mapState === "inspect") {
      url.searchParams.set("view", "inspect")
    }

    history.replaceState({ selectedLayerIndex }, "mapseek", url.href)
  }

  getInitialStateFromUrl = (mapStyle: StyleSpecification) => {
    const url = new URL(location.href)
    const modalParam = url.searchParams.get("modal")
    const uiState = useEditorUiStore.getState()

    if (modalParam && modalParam !== "") {
      const modals = modalParam.split(",")
      const modalObj: { [key: string]: boolean } = {}
      modals.forEach((modalName) => {
        modalObj[modalName] = true
      })

      uiState.setModalState(modalObj as Record<ModalTypes, boolean>)
    }

    const view = url.searchParams.get("view")
    if (view && view !== "") {
      this.setMapState(view as MapState)
    }

    const path = url.searchParams.get("layer")
    if (path) {
      try {
        const parts = path.split("~")
        const [hashVal, selectedLayerIndex] = [parts[0], parseInt(parts[1], 10)]

        let valid = true
        if (hashVal !== "-") {
          const currentHashVal = getCachedStyleHash(mapStyle)
          if (currentHashVal !== parseInt(hashVal, 10)) {
            valid = false
          }
        }
        if (valid && mapStyle.layers[selectedLayerIndex]) {
          uiState.setSelectedLayer(selectedLayerIndex, mapStyle.layers[selectedLayerIndex].id)
        }
      } catch (err) {
        console.warn(err)
      }
    }
  }

  onLayerSelect = (index: number) => {
    const ui = useEditorUiStore.getState()
    const layer = this.state.mapStyle.layers[index]
    if (!layer) return
    if (this.state.layerPreview) this.setState({ layerPreview: undefined })
    ui.setActiveSideView("layers")
    ui.setSelectedLayer(index, layer.id)
    this.setStateInUrl()
  }

  onLayerClose = () => {
    if (this.state.layerPreview) this.setState({ layerPreview: undefined })
    useEditorUiStore.getState().clearSelectedLayer()
    this.setStateInUrl()
  }

  setModal(modalName: ModalTypes, value: boolean) {
    useEditorUiStore.getState().setModal(modalName, value)
    this.setStateInUrl()
  }

  onChangeMaplibreGlDebug = (key: string, checked: boolean) => {
    const uiState = useEditorUiStore.getState()
    uiState.setMaplibreGlDebugOption(key as keyof typeof uiState.maplibreGlDebugOptions, checked)
  }

  onChangeOpenlayersDebug = (key: string, checked: boolean) => {
    const uiState = useEditorUiStore.getState()
    uiState.setOpenlayersDebugOption(key as keyof typeof uiState.openlayersDebugOptions, checked)
  }

  render() {
    const { mapStyle } = this.state
    const uiState = useEditorUiStore.getState()
    const { host } = this.props
    if (uiState.openFailed && host) return host.loadError(this)
    const {
      isOpen,
      sources,
      errors,
      selectedLayerIndex,
      activeSideView,
      mapView,
      maplibreGlDebugOptions,
      openlayersDebugOptions,
      spec,
      mapState,
      fileHandle,
    } = uiState
    // -1 means "no layer selected"; LayerList just compares indexes against
    // this value, so it'll render no row as selected. Falling back to 0
    // (the previous behaviour) made `background` keep its highlighted look
    // after the user closed the LayerEditor with the X button, which was
    // misleading — the editor is gone but the list says something is open.
    const currentTool = mapTools.find(([key]) => key === this.state.mapTool)
    const editorFolders = selectedLayerIndex === null ? undefined : this.editorFolders(mapStyle.metadata, mapStyle.layers)
    const resolvedSelectedLayerIndex = selectedLayerIndex ?? -1
    const maplibreDebugFlags = {
      showTileBoundaries: maplibreGlDebugOptions.showTileBoundaries,
      showCollisionBoxes: maplibreGlDebugOptions.showCollisionBoxes,
      showOverdrawInspector: maplibreGlDebugOptions.showOverdrawInspector,
    }

    const sidePanelContent = (() => {
      switch (activeSideView) {
        case "settings":
          return (
            <SettingsPanel
              onAISettings={host ? undefined : () => this.openAI("", undefined, true)}
              mapStyle={mapStyle}
              onUseCurrentView={this.getActiveMap() ? this.applyCurrentView : undefined}
              onStyleChanged={this.onStyleChanged}
              onChangeMetadataProperty={this.onChangeMetadataProperty}
            />
          )
        case "layers":
          return (
            <LayerList
              onLayerFile={this.onLayerFile}
              metadata={mapStyle.metadata}
              onMoveLayer={this.onMoveLayer}
              onLayerDestroy={this.onLayerDestroy}
              onLayerCopy={this.onLayerCopy}
              onLayerVisibilityToggle={this.onLayerVisibilityToggle}
              onLayersChange={this.onLayersChange}
              onLayerSelect={this.onLayerSelect}
              selectedLayerIndex={resolvedSelectedLayerIndex}
              layers={mapStyle.layers}
              sources={sources}
              errors={errors}
            />
          )
        case "codeEditor":
          return null
        default: {
          const ResourcePanel = resourcePanels[activeSideView]
          const panel = (
            <ResourcePanel
              mapStyle={mapStyle}
              onStyleChanged={this.onStyleChanged}
              onRetryMetadata={this.retrySourceMetadata}
            />
          )
          return host ? host.resources(this, panel) : panel
        }
      }
    })()

    const modals = [
      isOpen.export ? (
        <ModalExport
          key="modal-export"
          isOpen={isOpen.export}
          onOpenToggle={() => this.toggleModal("export")}
          mapStyle={mapStyle}
          getMap={this.getMapLibreMap}
          pngSupported={this._getRenderer() !== "ol"}
        />
      ) : null,
      <EditorFeedback
        key="editor-feedback"
        onRetry={this.handleSaveStyle}
        saveFailed={this.state.saveStatus === "error"}
      />,
      isOpen.sources ? (
        <ModalSources
          key="modal-sources"
          isOpen={isOpen.sources}
          onOpenToggle={() => this.toggleModal("sources")}
          mapStyle={mapStyle}
          onStyleChanged={this.onStyleChanged}
        />
      ) : null,
      isOpen.open ? (
        <ModalOpen
          key="modal-open"
          sampleStyle={this.props.initialStyle}
          isOpen={isOpen.open}
          onOpenToggle={() => this.toggleModal("open")}
          onStyleOpen={this.openStyle}
          fileHandle={fileHandle}
        />
      ) : null,
      isOpen.shortcuts ? (
        <ModalShortcuts
          key="modal-shortcuts"
          isOpen={isOpen.shortcuts}
          onOpenToggle={() => this.toggleModal("shortcuts")}
        />
      ) : null,
      isOpen.debug ? (
        <ModalDebug
          key="modal-debug"
          renderer={this._getRenderer()}
          mapView={mapView}
          isOpen={isOpen.debug}
          onOpenToggle={() => this.toggleModal("debug")}
          maplibreGlDebugOptions={maplibreDebugFlags}
          openlayersDebugOptions={openlayersDebugOptions}
          onChangeMaplibreGlDebug={this.onChangeMaplibreGlDebug}
          onChangeOpenlayersDebug={this.onChangeOpenlayersDebug}
        />
      ) : null,
    ]

    return (
      <AppLayout
        toolbar={
          <AppToolbar
            mapStyle={mapStyle}
            actions={host?.actions(this)}
            onStyleNameChange={this.handleStyleNameChange}
            previewing={!!this.state.historyPreview || this.pickingPreview}
            onTogglePanels={this.state.mapTool ? () => {
              this.setMapTool(null)
              uiState.setPanelsVisible(false)
            } : undefined}
            onSave={this.handleSaveStyle}
            onExport={this.handleExport}
            saveDisabled={
              !this.state.loaded || !!this.state.assistantBusy ||
              useEditorUiStore.getState().remoteSaving ||
              !!this.state.historyPreview ||
              this.pickingPreview ||
              errors.length > 0 ||
              Object.keys(useEditorUiStore.getState().draftErrors).length > 0 ||
              useEditorUiStore.getState().loadFailed
            }
            saveStatus={this.state.saveStatus}
            saveTime={this.state.saveTime}
            sources={sources}
            inspectModeEnabled={mapState === "inspect"}
            onStyleOpen={this.onStyleChanged}
            onStyleChanged={this.onStyleChanged}
            onToggleModal={this.toggleModal}
            mapState={mapState}
            renderer={this._getRenderer()}
          >
            <div className="flex shrink-0 items-center gap-0 sm:mx-1 sm:gap-1 lg:mx-3">
              <ToggleGroup
                aria-label="地图工具"
                spacing={1}
                surface="muted"
                size="sm"
                value={this.state.mapTool ? [this.state.mapTool] : []}
                onValueChange={([next]) => this.setMapTool(mapTools.find(([key]) => key === next)?.[0] ?? null)}
              >
                {mapTools.map(([key, label, Icon]) => {
                  if (key === "ai" && host) return null
                  const unsupported = key !== "ai" && key !== "history" && this._getRenderer() !== "mlgljs"
                  return (
                    <ToggleGroupItem key={key} value={key} aria-label={label}
                      title={unsupported ? "此工具需要 MapLibre 渲染器" : label}
                      disabled={unsupported || (key !== this.state.mapTool && !!Object.keys(uiState.draftErrors).length)}>
                      <Icon size={14} stroke={1.75} />
                      <span className="hidden sm:inline">{label}</span>
                    </ToggleGroupItem>
                  )
                })}
              </ToggleGroup>
              {host && (
                <Button variant="subtle" size="sm" aria-pressed={!!this.state.toolsOpen}
                  onClick={() => this.setState(({ toolsOpen }) => ({
                    toolsOpen: !toolsOpen, editingMode: toolsOpen ? "manual" : "tools",
                    mapTool: null, historyPreview: undefined, layerPreview: undefined,
                  }))}>
                  {host.toolsLabel}
                </Button>
              )}
              {this._getRenderer() === "mlgljs" && (
                <Button
                  variant="subtle"
                  size="sm-compact"
                  aria-label={i18n.t("Inspect properties")}
                  aria-pressed={mapState === "inspect"}
                  title={`${i18n.t("Inspect properties")} (I)`}
                  onClick={this.toggleInspect}
                >
                  <IconListDetails data-icon="inline-start" stroke={1.75} />
                  <span className="hidden lg:inline">{i18n.t("Inspect properties")}</span>
                </Button>
              )}
              <div className="mx-1 hidden h-4 w-px bg-border sm:block" />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="撤销样式修改"
                title="撤销样式修改"
                disabled={
                  this.revisionStore.currentIdx <= 0 ||
                  !!this.state.historyPreview || !!this.state.assistantBusy ||
                  uiState.remoteSaving
                }
                onClick={this.onUndo}
              >
                <IconArrowBackUp size={14} stroke={1.75} />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="重做样式修改"
                title="重做样式修改"
                disabled={
                  this.revisionStore.currentIdx >= this.revisionStore.revisions.length - 1 ||
                  !!this.state.historyPreview || !!this.state.assistantBusy ||
                  uiState.remoteSaving
                }
                onClick={this.onRedo}
              >
                <IconArrowForwardUp size={14} stroke={1.75} />
              </Button>
            </div>
          </AppToolbar>
        }
        assistant={host?.assistant(this)}
        toolKind={currentTool?.[0]}
        toolPanel={currentTool ? (
          <section aria-label={currentTool[1] + "面板"} className="flex h-full min-h-0 flex-col bg-card">
            <header className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3">
              <h2 className="m-0! flex items-center gap-2 text-body-md-strong">
                {React.createElement(currentTool[2], { size: 16, stroke: 1.75, className: "text-primary" })}
                {currentTool[1]}
              </h2>
              <Button size="icon-xs" variant="ghost" aria-label="关闭地图工具" title="关闭地图工具 (Esc)"
                onClick={() => this.setMapTool(null)}><IconX /></Button>
            </header>
            {currentTool[0] === "ai" ? (
              <AICartographyPanel
                session={this.ai}
                ensureOwner={() => this.styleStore?.ensureNoteOwner?.(this.getDesignSnapshot().style)}
                ready={this.state.loaded && !uiState.remoteSaving && !uiState.loadFailed &&
                  !errors.length && !Object.keys(uiState.draftErrors).length}
                getSnapshot={this.getDesignSnapshot}
                map={this.getMapLibreMap()}
                apply={this.applyCartography}
                onBusyChange={this.setAssistantBusy}
              />
            ) : (
              <MapDesignTools
                key={currentTool[0]}
                onPrompt={!host || host.onPrompt ? this.openAI : undefined}
                tab={currentTool[0]}
                busy={uiState.remoteSaving}
                ready={
                  this.state.loaded &&
                  !this.state.historyPreview &&
                  !uiState.loadFailed &&
                  !errors.length &&
                  !Object.keys(uiState.draftErrors).length
                }
                ensureNoteOwner={(document) => this.styleStore?.ensureNoteOwner?.(document)}
                getSnapshot={this.getDesignSnapshot}
                map={this.getMapLibreMap()}
                history={this.revisionStore.revisions}
                historyIndex={this.revisionStore.currentIdx}
                previewIndex={this.state.historyPreview ? this.revisionStore.revisions.indexOf(this.state.historyPreview) : null}
                onPreview={(index) =>
                  this.setState({
                    historyPreview: index === null ? undefined : this.revisionStore.revisions[index],
                  })
                }
                replace={this.replaceCartography}
                onPickPreview={this.onPickPreview}
                apply={this.applyCartography}
                onError={(error) => uiState.setInfos([error])}
              />
            )}
          </section>
        ) : undefined}
        iconRail={<AppIconRail onViewChange={this.setSideView} onPreload={preloadSidePanel} />}
        layerList={sidePanelContent || <div></div>}
        listWidth={activeSideView !== "layers" && activeSideView !== "codeEditor" ? "wide" : "default"}
        codeEditor={
          activeSideView === "codeEditor" ? (
            <CodeEditor value={mapStyle} onChange={this.onValidatedJsonChange} />
          ) : undefined
        }
        layerEditor={
          selectedLayerIndex !== null &&
          selectedLayerIndex >= 0 &&
          selectedLayerIndex < mapStyle.layers.length && editorFolders ? (
            <LayerEditor
              layer={mapStyle.layers[selectedLayerIndex]}
              layerIndex={selectedLayerIndex}
              folders={editorFolders.names}
              folder={editorFolders.byId.get(mapStyle.layers[selectedLayerIndex].id)}
              onFile={this.onLayerFile}
              onLayerPreview={this.onLayerPreview}
              onLayerChanged={this.onLayerChanged}
              sources={sources}
              spec={spec}
              onLayerIdChange={this.onLayerIdChange}
              onLayerDestroy={this.onLayerDestroy}
              isFirstLayer={selectedLayerIndex === 0}
              isLastLayer={selectedLayerIndex === mapStyle.layers.length - 1}
              onMoveLayer={this.onMoveLayer}
              onLayerCopy={this.onLayerCopy}
              onLayerVisibilityToggle={this.onLayerVisibilityToggle}
              onClose={this.onLayerClose}
              errors={errors}
            />
          ) : undefined
        }
        map={<MapResourcesContext value={this.resources}>{this.mapRenderer()}</MapResourcesContext>}
        modals={modals}
      />
    )
  }
}

export default function ConfirmableApp(props: Omit<React.ComponentProps<typeof App>, "confirm">) {
  const confirm = useConfirm()
  return <App {...props} confirm={confirm} />
}
