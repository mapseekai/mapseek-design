import { createStorageSession, type WorkbenchStorage } from "../lib/workbench-storage"
import { WorkbenchEdits, type EditRevision, type WorkbenchEdit, type WorkbenchEditAssociation, type WorkbenchSaveContext } from "../lib/workbench-edits"
import { WorkbenchHistory } from "./WorkbenchHistory"
import { editableLayers, syncEditedLayer, syncPresetLayers, type StyleLibraryImportContext, type StyleLibrarySaveContext } from "../lib/style-library"
import { validateLayerEdit } from "../lib/validate-layer-edit"
import { toggleVisibility } from "../lib/layer-visibility"
import React from "react"
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconPointer, IconMessage, IconHistory, IconX, IconSparkles,
  IconListDetails,
} from "@tabler/icons-react"
import { Alert } from "../ui/components/alert"
import { Button } from "../ui/components/button"
import { Separator } from "../ui/components/separator"
import { Tooltip } from "../ui/components/tooltip"
import { ToggleGroup, ToggleGroupItem } from "../ui/components/toggle-group"
import { createCartographySession, emptyConversation, mapPrompt, type MapContext } from "../lib/store/cartography-session"
import type { WorkbenchNotes } from "../lib/map-design-notes"
import type { MapTool, PickContext } from "./MapDesignTools"
import { ConfirmProvider, useConfirm, type ConfirmOptions } from "../ui/components/confirm-dialog"
import cloneDeep from "lodash.clonedeep"
import { createEditorFolderSelector, dropLayer, fileIntoFolder, folderKey, readFolders, type Folder } from "../lib/layer-folders"
import hash from "string-hash"
import { PMTiles } from "pmtiles"
import type {
  Map,
  FitBoundsOptions,
  LayerSpecification,
  StyleSpecification,
  ValidationError,
  SourceSpecification,
} from "maplibre-gl"
import { validateDocument } from "../../style-document"
import { StyleHistory } from "../lib/style-history"
import type { StyleFieldSpec, StyleSpecRoot } from "../../style-spec-types"

import { MapResources, MapResourcesContext } from "../lib/map-resources"
import { renderContext, type WorkbenchRendering } from "../lib/workbench-rendering"
import type { WorkbenchPlaceSearch } from "../lib/place-search"
import type { WorkbenchCartography } from "../lib/workbench-cartography"
import type { Theme as WorkbenchTheme } from "../ui/components/theme-provider"
import MapMaplibreGl from "./MapMaplibreGl"
import LayerList from "./LayerList"
import LayerEditor from "./LayerEditor"
import { MapToolLoading } from "./MapToolLoading"
import { type SaveStatus, type WorkbenchToolbarMenuItem } from "./AppToolbar"
import AppToolbar from "./AppToolbar"
import { exportMapPng } from "../lib/export-style"
import AppLayout from "./AppLayout"
import AppIconRail from "./AppIconRail"

import i18n from "../i18n"
import { useTranslation } from "react-i18next"
import EditorFeedback from "./EditorFeedback"
import CodeEditor from "./CodeEditor"
import { lazyModal, lazyPanel } from "./lazy-panel"

const AICartographyPanel = lazyPanel(
  () => import("./AICartographyPanel"),
  "Loading AI Cartography…",
  "Could not load AI Cartography. Please retry.",
)
const MapDesignTools = lazyPanel(
  () => import("./MapDesignTools"),
  null,
  "Could not open map design tools.",
  MapToolLoading,
)
const SettingsPanel = lazyPanel(() => import("./SettingsPanel"), "Loading panel…", "Could not open panel.")
const resourcePanels = {
  styles: lazyPanel(() => import("./StyleLibraryPanel"), "Loading panel…", "Could not open panel."),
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
  type MapState,
  type ModalTypes,
  type SourceWithLayers,
  isModalType,
  createEditorUiStore,
  EditorUiContext,
  type EditorUiStore,
  useEditorUiStore,
} from "../lib/store/editor-ui-store"
import LayerWatcher from "../lib/layerwatcher"
import tokens from "../config/tokens.json"
import isEqual from "lodash.isequal"
import {
  type MappedError,
  type OnStyleChangedCallback,
  type OnStyleChangedOpts,
  type StyleSpecificationWithId,
} from "../lib/definitions"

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

function isMapState(value: string): value is MapState {
  return value === "map" || value === "inspect" || value === "filter-achromatopsia" ||
    value === "filter-deuteranopia" || value === "filter-protanopia" || value === "filter-tritanopia"
}

const mapTools = [
  ["ai", "AI Cartography", IconSparkles],
  ["pick", "Pick feature to style", IconPointer],
  ["notes", "Note history", IconMessage],
  ["history", "Version history", IconHistory],
] as const

type AppState = {
  mapTool: MapTool | "ai" | null
  assistantBusy?: boolean
  toolsOpen?: boolean
  editingMode?: "manual" | "tools"
  historyPreviewIndex?: number
  historyPreview?: StyleSpecificationWithId
  layerPreview?: StyleSpecificationWithId
  loaded: boolean
  mapStyle: StyleSpecificationWithId
  dirtyMapStyle?: StyleSpecificationWithId
  saveStatus: SaveStatus
  saveTime: string
  exportingPng?: boolean
}

export type WorkbenchToolbarContext = {
  style: StyleSpecificationWithId
  canEdit: boolean
  editor: App
}

export type WorkbenchToolbarActions = {
  primary?(context: WorkbenchToolbarContext): React.ReactElement | null
  more?(context: WorkbenchToolbarContext): readonly WorkbenchToolbarMenuItem[]
}

export type WorkbenchDocument = {
  savedStyle: StyleSpecificationWithId
  draftStyle?: StyleSpecificationWithId
  savedVersion?: string
}

export type WorkbenchStoreContext = {
  open(document: WorkbenchDocument): void
  signal: AbortSignal
}

export type WorkbenchResourceContext = {
  style: StyleSpecificationWithId
  revision: number
  canEdit: boolean
  commit(next: StyleSpecificationWithId): boolean
  setFontLabels?(glyphs: string, labels: Record<string, string>): boolean
  fitBounds(bounds: [number, number, number, number], options?: FitBoundsOptions): void
}

export type WorkbenchDocumentHost = {
  open?(
    onStyleChanged: OnStyleChangedCallback,
    confirm: (options: ConfirmOptions) => Promise<boolean>,
    initialStyle: StyleSpecification | undefined,
    context: WorkbenchStoreContext,
  ): Promise<StyleStorage>
  editAssociation?: WorkbenchEditAssociation
  save?(style: StyleSpecificationWithId, map: Map | null, context?: WorkbenchSaveContext): Promise<void | { version: string }>
  onSaved?(): void
  notes?: WorkbenchNotes
}

type ResourceSlot = {
  select?(context: WorkbenchResourceContext): React.ReactElement | null
}

export type WorkbenchResources = {
  sources?: ResourceSlot & {
    labels?: Readonly<Record<string, string>> |
      ((sources: StyleSpecification["sources"]) => Readonly<Record<string, string>>)
  }
  fonts?: ResourceSlot & { labels?(url: string): Promise<Record<string, string> | undefined> }
  icons?: ResourceSlot
  styles?: ResourceSlot & {
    import?(context: StyleLibraryImportContext): React.ReactElement | null
    save?(context: StyleLibrarySaveContext): React.ReactElement | null
  }
}

export type WorkbenchServices = {
  placeSearch?: WorkbenchPlaceSearch
  cartography?: WorkbenchCartography
}

export type WorkbenchEnvironment = {
  theme?(): WorkbenchTheme | undefined
  locale?(): string | undefined
  subscribe?(notify: () => void): () => void
}

export type WorkbenchUI = {
  toolbar?: WorkbenchToolbarActions
  assistant?(editor: App): React.ReactElement
  toolsLabel?: string
  onPrompt?(text: string, picked?: PickContext): void
  loadError?(editor: App): React.ReactElement
}

export type WorkbenchHost = {
  document?: WorkbenchDocumentHost
  resources?: WorkbenchResources
  storage?: WorkbenchStorage
  rendering?: WorkbenchRendering
  services?: WorkbenchServices
  environment?: WorkbenchEnvironment
  ui?: WorkbenchUI
}

type AppProps = {
  uiStore?: EditorUiStore
  shortcutRoot?: HTMLElement
  host?: WorkbenchHost
  initialStyle?: StyleSpecification
  confirm(options: ConfirmOptions): Promise<boolean>
}

export class App extends React.Component<AppProps, AppState> {
  private readonly renamedLayers = new WeakMap<LayerSpecification, LayerSpecification>()
  storage = createStorageSession(this.props.host?.storage)
  private edits?: WorkbenchEdits
  private ai = createCartographySession(this.props.host?.services?.cartography, this.storage)
  private aiGeneration = 0
  draftRevision = 0
  private resourceSession = 0
  private renderScope?: string
  private renderGeneration = 0
  revisionStore: StyleHistory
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
  private unsubscribeHost?: () => void
  private disconnectStorage?: void | (() => void)
  private noteScope?: string | null
  private noteGeneration = 0
  mapInstance: Map | null = null
  saving = false
  readonly uiStore: EditorUiStore
  private draftSequence = 0
  private initializing = false
  private storeController?: AbortController
  private saveWarning?: { messages: string[]; draft: boolean }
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
  private flushStorage = () => {
    void this.storage?.flush().catch(() => { /* The storage indicator owns retry. */ })
  }
  handleBeforeUnload = (event: BeforeUnloadEvent) => {
    this.flushPendingDraft()
    const phase = this.storage?.getSnapshot().phase
    this.flushStorage()
    if (this.leaving) {
      this.leaving = false
      return
    }
    if (
      this.hasUnsavedChanges() || phase === "pending" || phase === "failed" || phase === "conflict" ||
      this.uiStore.getState().remoteSaving ||
      Object.keys(this.uiStore.getState().draftErrors).length
    ) {
      event.preventDefault()
      event.returnValue = ""
    }
  }

  constructor(props: AppProps) {
    super(props)
    this.noteScope = this.storage?.notes ? this.storage.scope : props.host?.document?.notes?.noteKey()
    this.renderScope = props.host?.rendering?.scopeKey?.()
    this.uiStore = props.uiStore ?? (props.host || props.shortcutRoot ? createEditorUiStore() : useEditorUiStore)

    this.revisionStore = new StyleHistory()

    this.state = {
      mapTool: null,
      loaded: false,
      mapStyle: style.emptyStyle,
      saveStatus: "idle",
      saveTime: "",
    }

    this.layerWatcher = new LayerWatcher({
      onGeometryTypesChange: (geometryTypes) => this.uiStore.setState({ geometryTypes }),
      onVectorLayersChange: (v) => this.uiStore.getState().setVectorLayers(v),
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


  getMapLibreMap = () => this.mapInstance

  getCurrentCamera() {
    const map = this.getMapLibreMap()
    if (!map) return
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

  private showSaveWarning(messages: string[], draft = false) {
    this.saveWarning = { messages, draft }
    this.uiStore.getState().setInfos(messages)
    this.setState({ saveStatus: "error" })
  }

  private clearSaveWarning() {
    const ui = this.uiStore.getState()
    if (ui.infos === this.saveWarning?.messages) ui.setInfos([])
    this.saveWarning = undefined
  }

  private get pickingPreview() {
    return this.state.mapTool === "pick" && !!this.state.layerPreview
  }

  handleSaveStyle = async () => {
    const ui = this.uiStore.getState()
    if (this.initializing || !this.styleStore || this.saving || this.readOnlyPreview || this.state.assistantBusy || ui.remoteSaving || ui.loadFailed) return
    if (this.storage?.edits && !this.storage.isCurrent()) return
    const snapshot = Object.assign(cloneDeep(this.getDesignSnapshot().style), this.getCurrentCamera())
    const errors = validateDocument(snapshot)
      .map((error) => error.message)
      .concat(Object.values(ui.draftErrors).flat())
    if (errors.length) {
      this.showSaveWarning([i18n.t("Fix validation errors before saving."), ...errors])
      return
    }
    // Keep the current camera in the draft and in undo history.
    if (!isEqual(snapshot, this.getDesignSnapshot().style))
      this.onStyleChanged(snapshot, { save: false })
    this.clearSaveWarning()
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
    const write = ++this.draftSequence
    const provider = this.props.host?.document
    try {
      if (this.edits) {
        const edits = this.edits
        const context = edits.saveContext()
        await edits.ensureRecorded()
        if (this.edits !== edits || !this.storage?.isCurrent() || this.isUnmounted) return
        let version: string | undefined
        if (provider?.save) {
          const result = await provider.save(snapshot, this.getMapLibreMap(), context)
          version = result?.version
        } else {
          await this.styleStore.save(snapshot, "valid")
        }
        if (this.edits !== edits || !this.storage?.isCurrent() || this.isUnmounted) return
        edits.acknowledge(snapshot, context.revisionId, version)
      } else if (provider?.save) await provider.save(snapshot, this.getMapLibreMap())
      else await this.styleStore.save(snapshot, "valid")
      if (this.isUnmounted || this.state.mapStyle.id !== snapshot.id) return
      this.savedStyle = snapshot
      if (revision === this.draftRevision) provider?.onSaved?.()
      if (write !== this.draftSequence) {
        if (!this.saveWarning) this.setState({ saveStatus: this.hasUnsavedChanges() ? "idle" : "success" })
        return
      }
      this.clearSaveWarning()
      this.setState(
        {
          saveStatus: revision === this.draftRevision ? "success" : "idle",
          saveTime: new Date().toLocaleString(),
        },
        this.setStateInUrl,
      )
    } catch (error) {
      if (this.isUnmounted || this.state.mapStyle.id !== snapshot.id) return
      if (this.storage?.edits && !this.storage.isCurrent()) return
      // A newer local draft can supersede local feedback, but cannot acknowledge a host save.
      if (write !== this.draftSequence && (!provider?.save || this.saveWarning?.draft)) return
      if ((provider?.save || hadPendingDraft) && revision === this.draftRevision) this.saveStyle(snapshot)
      this.showSaveWarning([
        i18n.t("Save failed. Please retry."),
        error instanceof Error ? error.message : String(error),
      ])
    } finally {
      this.saving = false
      ui.setRemoteSaving(false)
    }
  }

  private openAI = (context: MapContext = {}, settings = false) => {
    if (this.props.host?.ui?.assistant && !this.props.host.services?.cartography) {
      this.props.host.ui?.onPrompt?.(mapPrompt(context), context.picked)
      this.setState({ toolsOpen: true, editingMode: "tools", mapTool: null, layerPreview: undefined, historyPreview: undefined })
      return
    }
    this.ai.setState(({ notes }) => ({
      ...context,
      notes: context.notes
        ? [...notes.filter((note) => !context.notes?.some((next) => next.id === note.id)), ...context.notes]
        : notes,
      settings,
    }))
    this.setMapTool("ai")
  }

  private setAssistantBusy = (assistantBusy: boolean) => this.setState({ assistantBusy })

  setMapTool = (mapTool: MapTool | "ai" | null) => {
    if (mapTool !== this.state.mapTool) this.resourceSession++
    if (mapTool) this.setMapState("map")
    this.setState({ mapTool, historyPreview: undefined, layerPreview: undefined,
      toolsOpen: false, editingMode: "manual", assistantBusy: false })
  }

  toggleInspect = () => {
    if (this.state.mapTool) this.setMapTool(null)
    this.setMapState(this.uiStore.getState().mapState === "inspect" ? "map" : "inspect")
  }

  setSideView = (view: AppSideView) => {
    if (this.state.mapTool) this.setMapTool(null)
    this.uiStore.getState().setActiveSideView(view)
    if (view !== "layers" && this.state.layerPreview) this.setState({ layerPreview: undefined })
    this.setStateInUrl()
  }

  private get readOnlyPreview() {
    return !!this.state.historyPreview || this.pickingPreview
  }

  toggleModal = (modalName: ModalTypes) => {
    const ui = this.uiStore.getState()
    if ((modalName === "open" || modalName === "export") && !ui.isOpen[modalName] && this.readOnlyPreview) return
    ui.toggleModal(modalName)
  }

  handleExport = () => {
    this.toggleModal("export")
  }

  handleExportPng = async () => {
    const map = this.getMapLibreMap()
    if (!map || this.state.exportingPng || !this.state.loaded || this.readOnlyPreview) return
    this.setState({ exportingPng: true })
    try {
      await exportMapPng(map, this.state.mapStyle.name)
    } catch {
      if (!this.isUnmounted) {
        this.uiStore.getState().setInfos([i18n.t("Map image could not be exported.")])
      }
    } finally {
      if (!this.isUnmounted) this.setState({ exportingPng: false })
    }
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
          this.toggleInspect()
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
          e.target.closest('[role="dialog"], [role="alertdialog"], [aria-haspopup], [data-slot="popover-content"], [data-wd-key="map:search-control"]')) return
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
      this.uiStore.getState().isOpen.shortcuts ||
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
    const overlay = '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"], [data-slot="select-content"], [data-slot="popover-content"]'
    if (e.composedPath().some(node => node instanceof Element && node.matches(overlay))) return
    const root = this.props.shortcutRoot ?? document
    if (root.querySelector('[aria-haspopup][aria-expanded="true"], [role="dialog"][data-open], [role="alertdialog"][data-open]')) return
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

  private connectStorage() {
    if (this.storage) this.disconnectStorage = this.props.host?.storage?.connect?.(this.storage)
  }

  private onLanguageChanged = () => {
    if (!this.isUnmounted) this.forceUpdate()
  }

  componentDidMount() {
    this.isUnmounted = false
    i18n.on("languageChanged", this.onLanguageChanged)
    if (this.storage?.signal.aborted) this.storage = createStorageSession(this.props.host?.storage)
    if (this.ai.lifetime.signal.aborted) this.ai = createCartographySession(this.props.host?.services?.cartography, this.storage)
    this.connectStorage()
    if (this.storage) window.addEventListener("pagehide", this.flushStorage)
    this.unsubscribeHost = this.props.host?.environment?.subscribe?.(() => {
      if (this.isUnmounted) return
      const storage = this.props.host?.storage
      const changedStorage = this.storage?.scope !== storage?.scopeKey()
      if (changedStorage && this.storage) {
        this.disconnectStorage?.()
        this.storage.dispose()
        this.resourceSession++
        this.ai.lifetime.abort()
        if (this.storage.edits || this.storage.buffers) {
          this.storeController?.abort()
          this.uiStore.setState({ openFailed: true, loadFailed: true, infos: [i18n.t("The storage scope changed. Reopen this document.")] })
          this.forceUpdate()
          return
        }
        this.storage = createStorageSession(storage)
        this.connectStorage()
      } else this.storage?.refresh()
      const renderScope = this.props.host?.rendering?.scopeKey?.()
      if (renderScope !== this.renderScope) {
        this.renderScope = renderScope
        this.renderGeneration++
        this.resourceSession++
        this.clearResources()
        this.layerWatcher.dispose()
        this.layerWatcher.setSourceDefinitions({})
        void this.fetchSources()
        void this.updateIcons(this.state.mapStyle.sprite)
        void this.updateFonts(this.state.mapStyle.glyphs ?? "")
      }
      const scope = this.storage?.notes ? this.storage.scope : this.props.host?.document?.notes?.noteKey()
      const notesChanged = scope !== this.noteScope
      if (notesChanged) {
        this.noteScope = scope
        this.noteGeneration++
      }
      // Sent notes also live in the transcript and per-model histories.
      if (notesChanged || !this.ai.isCurrent()) {
        this.aiGeneration++
        this.ai.lifetime.abort()
        this.ai = createCartographySession(this.props.host?.services?.cartography, this.storage)
        this.setAssistantBusy(false)
      }
      this.forceUpdate()
    })
    return this.initializeStyleStore()
  }

  private async initializeStyleStore() {
    this.initializing = true
    this.storeController = new AbortController()
    const { signal } = this.storeController
    const { initialStyle } = this.props
    const host = this.props.host?.document
    const fail = (error: unknown) => {
      if (signal.aborted) return
      this.storeController?.abort()
      this.styleStore?.dispose?.()
      this.styleStore = null
      this.uiStore.setState({
        openFailed: true,
        loadFailed: true,
        infos: [i18n.t("Failed to open style. {{message}}", { message: String(error) })],
      })
      this.setState({ saveStatus: "error" })
    }

    // The store and the document may arrive in either order.
    let pending: WorkbenchDocument | undefined
    let openedId: string | undefined
    const session = this.storage
    if ((session?.edits || session?.buffers) && !session.isCurrent()) {
      fail(i18n.t("The storage scope changed. Reopen this document."))
      return
    }
    const activate = (document: WorkbenchDocument, stored?: WorkbenchEdit) => {
      const { savedStyle } = document
      let { draftStyle } = document
      if (session?.edits) {
        if (this.storage !== session || !session.isCurrent()) return
        this.edits = new WorkbenchEdits(
          { session, client: session.edits }, savedStyle, document.savedVersion, host?.editAssociation,
        )
        draftStyle = this.edits.open(stored, draftStyle)
      }
      openedId = savedStyle.id
      this.onStyleChanged(savedStyle, { initialLoad: true, save: false })
      if (!this.savedStyle) return
      this.initializing = false
      if (draftStyle && !isEqual(savedStyle, draftStyle)) {
        this.onStyleChanged(draftStyle, { save: false, recovering: true })
      }
      if (this.edits) this.revisionStore.target = this.edits.currentTarget
      this.finishLoading()
    }
    const start = () => {
      if (!this.styleStore || !pending || signal.aborted) return
      const document = pending
      if (!session?.edits) {
        pending = undefined
        activate(document)
        return
      }
      const client = session.edits
      const load = async () => {
        if (signal.aborted || this.storage !== session || !session.isCurrent()) return
        const refresh = session.getSnapshot().refresh
        try {
          const record = await client.read("head")
          if (signal.aborted || this.storage !== session || !session.isCurrent() || pending !== document) return
          pending = undefined
          activate(document, record?.value)
        } catch (error) {
          if (signal.aborted || !session.isCurrent() || (pending && pending !== document)) return
          if (session.getSnapshot().phase !== "failed") {
            fail(error)
            return
          }
          // Never treat a failed read as an empty draft.
          const unsubscribe = session.subscribe(() => {
            if (refresh === session.getSnapshot().refresh) return
            unsubscribe()
            void load()
          })
          signal.addEventListener("abort", unsubscribe, { once: true })
        }
      }
      void load()
    }
    const receive = (document: WorkbenchDocument) => {
      try {
        const { savedStyle, draftStyle } = document
        if (typeof savedStyle.id !== "string" || !savedStyle.id.trim() ||
          (draftStyle !== undefined && draftStyle.id !== savedStyle.id)) {
          throw new TypeError("Saved and draft styles must identify the same document.")
        }
        pending = cloneDeep({
          savedStyle: parseImportedStyle(savedStyle),
          savedVersion: document.savedVersion,
          draftStyle: draftStyle === undefined ? undefined : parseImportedStyle(draftStyle),
        })
        start()
      } catch (error) {
        fail(error)
      }
    }
    const open = (document: WorkbenchDocument) => {
      if (!signal.aborted && this.initializing && !pending) receive(document)
    }
    const changed: OnStyleChangedCallback = (mapStyle, opts) => {
      if (signal.aborted) return
      if (!this.initializing) {
        if (!host?.open || (this.getDesignSnapshot().style.id === openedId && mapStyle.id === openedId)) {
          this.onStyleChanged(mapStyle, opts)
        }
        return
      }
      if (!host?.open) {
        pending = { savedStyle: mapStyle }
        start()
        return
      }
      // Legacy hosts can deliver the saved style and then a recovered draft.
      receive(pending ? { ...pending, draftStyle: mapStyle } : { savedStyle: mapStyle })
    }
    const confirm: AppProps["confirm"] = async options =>
      !signal.aborted && (await this.props.confirm(options)) && !signal.aborted
    let store: StyleStorage
    try {
      store = host?.open
        ? await host.open(changed, confirm, initialStyle, { open, signal })
        : await createStyleStore(changed, confirm, initialStyle, { embedded: !!this.props.shortcutRoot, uiStore: this.uiStore })
    } catch (error) {
      fail(error)
      return
    }
    if (signal.aborted || this.uiStore.getState().openFailed) {
      store.dispose?.()
      return
    }
    this.styleStore = store
    start()
  }

  private finishLoading() {
    this.setState({ loaded: true })
    window.addEventListener("beforeunload", this.handleBeforeUnload)
    window.addEventListener("keydown", this.handleKeyPress)
    document.body.addEventListener("keyup", this.handleShortcutKeyUp)
    this.uiUnsubscribe = this.uiStore.subscribe((next, prev) => {
      const panelChanged = next.activeSideView !== prev.activeSideView || next.panelsVisible !== prev.panelsVisible
      if (panelChanged) this.resourceSession++
      const shouldRender =
        next.selectedLayerIndex !== prev.selectedLayerIndex ||
        panelChanged ||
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
        (next.isOpen.debug && next.mapView !== prev.mapView)
      if (shouldRender && !this.isUnmounted) this.forceUpdate()
    })
  }

  componentWillUnmount() {
    this.isUnmounted = true
    i18n.off("languageChanged", this.onLanguageChanged)
    this.unsubscribeHost?.()
    window.removeEventListener("pagehide", this.flushStorage)
    this.ai.lifetime.abort()
    this.disconnectStorage?.()
    this.storage?.dispose()
    this.storeController?.abort()
    this.mapInstance = null
    window.removeEventListener("beforeunload", this.handleBeforeUnload)
    window.removeEventListener("keydown", this.handleKeyPress)
    document.body.removeEventListener("keyup", this.handleShortcutKeyUp)
    this.uiUnsubscribe?.()
    this.layerWatcher.dispose()
    this.flushPendingDraft()
    this.styleStore?.dispose?.()
    this.styleStore = null
    if (this.urlStateTimer !== null) {
      globalThis.clearTimeout(this.urlStateTimer)
      this.urlStateTimer = null
    }
    this.clearResources()
  }

  private metadataController = new AbortController()

  private metadataRequest() {
    const rendering = this.props.host?.rendering
    if (!rendering?.transformRequest) return
    const { signal } = this.metadataController
    const context = renderContext(signal, undefined, rendering)
    return async (url: string, type: "Source" | "Glyphs" | "SpriteJSON" | "SpriteImage") => {
      const request = await context.transformRequest(url, type)
      return { ...request, signal }
    }
  }

  private clearResources() {
    this.metadataController.abort()
    this.metadataController = new AbortController()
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
    const write = ++this.draftSequence
    try {
      await this.styleStore?.save(snapshot, this.pendingValidation)
      if (this.isUnmounted || write !== this.draftSequence || this.state.mapStyle.id !== snapshot.id) return
      // A successful background write cannot clear a failed explicit host save.
      if (this.props.host?.document?.save && this.saveWarning && !this.saveWarning.draft) return
      this.clearSaveWarning()
      if (this.state.saveStatus === "saving" || this.state.saveStatus === "error") {
        this.setState({ saveStatus: this.hasUnsavedChanges() ? "idle" : "success" })
      }
    } catch (error) {
      if (this.isUnmounted || write !== this.draftSequence || this.state.mapStyle.id !== snapshot.id) return
      this.showSaveWarning([i18n.t("Draft could not be saved. Export your changes."), String(error)], true)
    }
  }

  scheduleSetStateInUrl = () => {
    if (this.props.shortcutRoot) return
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
    if (this.storage?.edits) return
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
    this.uiStore.setState(({ spec }) => ({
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
      if (!glyphUrl) return
      const labels = await this.props.host?.resources?.fonts?.labels?.(glyphUrl)
      if (this.isUnmounted || request !== this.fontsRequest) return
      const fonts = labels ? Object.keys(labels) : await downloadGlyphsMetadata(glyphUrl, this.resources, this.metadataRequest())
      if (this.isUnmounted || request !== this.fontsRequest) return
      if (labels) this.uiStore.setState({ fontNames: labels })
      const uiState = this.uiStore.getState()
      uiState.setSpec(updateRootSpec(uiState.spec, "glyphs", fonts))
    } catch (error) {
      if (this.isUnmounted || request !== this.fontsRequest) return
      const ui = this.uiStore.getState()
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
    const state = this.uiStore.getState()
    if (
      state.spec.$root.sprite?.values &&
      isEqual(state.spec.$root.sprite.values, icons) &&
      isEqual(state.spriteSources, spriteSources) &&
      Object.keys(state.spritePreviews).length === Object.keys(previews).length &&
      Object.entries(previews).every(([key, value]) => state.spritePreviews[key] === value)
    ) {
      return
    }
    this.uiStore.setState({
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
      }, this.metadataRequest(), this.resources)
        .then(
          (icons) => {
            atlas.icons = icons
            if (this.spriteAtlases.get(key) === atlas) this.publishIcons()
          },
          (error: unknown) => {
            if (this.isUnmounted || this.spriteAtlases.get(key) !== atlas) return
            this.uiStore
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

  // InputJson only emits a full document after validateDocument succeeds.
  private onValidatedJsonChange = (value: StyleSpecificationWithId) => {
    // Text edits belong to the open document. Only imports can allocate a new draft.
    const edit = { ...value, id: this.state.mapStyle.id }
    this.onStyleChanged(edit, { validatedStyle: edit })
  }

  onStyleChanged = (
    newStyle: StyleSpecificationWithId,
    opts: OnStyleChangedOpts & {
      restoreHistory?: boolean
      recovering?: boolean
      editSource?: EditRevision["source"]
      editTarget?: Pick<EditRevision, "revisionId" | "association">
      validatedStyle?: StyleSpecificationWithId
      editedLayerIndex?: number
    } = {},
  ): void => {
    if (this.initializing && !opts.initialLoad) return
    if (this.storage?.edits) {
      if (!this.storage.isCurrent()) return
      if (this.edits && !this.initializing && (opts.initialLoad || this.getDesignSnapshot().style.id !== newStyle?.id)) return
    }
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
      this.uiStore
        .getState()
        .setInfos([i18n.t("A style must contain a sources object and a layers array.")])
      return
    }
    if (hasInvalidLayerIds(newStyle.layers)) {
      this.uiStore.getState().setInfos([i18n.t("Names must be non-empty and unique.")])
      return
    }
    // A host can supply a saved map and its draft before React commits either.
    // The revision store already points to the saved map in that case.
    const switchingDocument = newStyle.id !== this.getDesignSnapshot().style.id
    if (switchingDocument) {
      this.savedStyle = null
      this.unsavedCache = null
    }
    if (opts.initialLoad || switchingDocument) {
      this.ai.setState({ ...emptyConversation, histories: new globalThis.Map(), settings: false, approval: "ask" })
      if (this.state.mapTool === "ai") this.setMapTool(null)
    }
    this.draftRevision++
    const submittedStyle = newStyle
    // initializeStyleStore already copied the incoming document at the host boundary.
    const copiedByHostStore = this.initializing && this.props.host?.document?.open
    const normalized = style.ensureStyleValidity(opts.initialLoad && !copiedByHostStore ? cloneDeep(newStyle) : newStyle)
    const editedIndex = normalized === submittedStyle ? opts.editedLayerIndex : undefined
    newStyle = editedIndex !== undefined
      ? syncEditedLayer(this.state.mapStyle, normalized, editedIndex)
      : syncPresetLayers(normalized)
    opts = {
      save: true,
      addRevision: true,
      initialLoad: false,
      ...opts,
    }

    // For the style object, find the urls that has "{key}" and insert the correct API keys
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
      : previousValid && editedIndex !== undefined
        ? validateLayerEdit(this.state.mapStyle, newStyle, editedIndex)
        : validateDocument(newStyle)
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
        (!previousValid && validateDocument(this.state.mapStyle).length ? style.emptyStyle : this.state.mapStyle))
      : undefined

    // Recovery can deliver two revisions before React commits the first one.
    // Undo and redo have already moved the revision cursor to the target.
    const previous = opts.addRevision ? this.getDesignSnapshot().style : this.state.mapStyle
    if (newStyle["font-faces"] !== previous["font-faces"]) {
      this.uiStore.setState({ customFonts: Object.keys(newStyle["font-faces"] ?? {}) })
    }
    if (newStyle.glyphs !== previous.glyphs) {
      this.updateFonts(newStyle.glyphs as string)
    }
    if (newStyle.sprite !== previous.sprite) {
      this.updateIcons(newStyle.sprite)
    }

    if (opts.addRevision) {
      this.revisionStore.addRevision(newStyle, errors.length > 0)
    }
    if (this.edits && !opts.initialLoad && !opts.recovering && (opts.editSource || opts.save || opts.addRevision)) {
      this.edits.record(newStyle, opts.editSource ?? "manual", errors.length ? "invalid" : "valid", opts.editTarget)
      this.revisionStore.target = this.edits.currentTarget
    } else if (opts.save) {
      this.saveStyle(newStyle, errors.length ? "invalid" : "valid")
    }

    const prevErrors = this.uiStore.getState().errors
    if (
      prevErrors.length !== mappedErrors.length ||
      (mappedErrors.length > 0 && !isEqual(prevErrors, mappedErrors))
    ) {
      this.uiStore.getState().setErrors(mappedErrors)
    }
    this.setState(
      {
        mapStyle: newStyle,
        dirtyMapStyle: dirtyMapStyle,
        layerPreview: undefined,
        saveStatus: this.uiStore.getState().loadFailed
          ? "error"
          : this.saving
            ? "saving"
            : !this.isStyleUnsaved(newStyle)
              ? "success"
              : "idle",
      },
      () => {
        // An open picker holds a local color draft. Resync it after undo/redo commits.
        if (opts.addRevision === false) this.uiStore.colors.getState().clearActiveColor()
        this.scheduleFetchSources()
        this.scheduleSetStateInUrl()
      },
    )
  }

  onUndo = () => {
    if (this.state.historyPreview || this.state.assistantBusy) return
    if (this.revisionStore.currentIdx <= 0) return
    if (this.storage?.edits && !this.storage.isCurrent()) return
    const activeStyle = this.revisionStore.undo()
    if (activeStyle) this.onStyleChanged(activeStyle, {
      addRevision: false, editSource: "undo", editTarget: this.revisionStore.target,
    })
  }

  getDesignSnapshot = () => ({
    style: this.revisionStore.current ?? this.state.mapStyle,
    revision: this.draftRevision,
  })

  private resourceContext(view: keyof typeof resourcePanels): WorkbenchResourceContext {
    const { style: current, revision } = this.getDesignSnapshot()
    const session = this.resourceSession
    const canEdit = () => {
      const ui = this.uiStore.getState()
      return !this.isUnmounted && this.state.loaded && session === this.resourceSession && ui.activeSideView === view &&
        ui.panelsVisible && !this.state.mapTool &&
        !this.readOnlyPreview && !this.saving && !ui.remoteSaving && !this.state.assistantBusy &&
        !ui.loadFailed && !ui.errors.length && !Object.keys(ui.draftErrors).length
    }
    let snapshot: StyleSpecificationWithId | undefined
    let cameraRevision = revision
    return {
      // Large inline sources only need copying when the renderer reads the style.
      get style() { return snapshot ??= cloneDeep(current) },
      revision,
      canEdit: canEdit(),
      commit: next => {
        if (!canEdit() || this.draftRevision !== revision || next?.id !== current.id) return false
        let edit: StyleSpecificationWithId
        try {
          edit = parseImportedStyle(cloneDeep(next))
          if (validateDocument(edit).length || isEqual(edit, current)) return false
        } catch {
          return false
        }
        this.onStyleChanged(edit, { validatedStyle: edit })
        cameraRevision = this.draftRevision
        return cameraRevision !== revision
      },
      setFontLabels: view === "fonts" ? (glyphs, labels) => {
        if (!canEdit() || this.draftRevision !== cameraRevision || this.getDesignSnapshot().style.glyphs !== glyphs)
          return false
        const ui = this.uiStore.getState()
        const names = Object.keys(labels)
        this.fontsRequest++
        if (!isEqual(ui.fontNames, labels) || !isEqual(ui.spec.$root.glyphs?.values, names))
          this.uiStore.setState({ fontNames: { ...labels }, spec: updateRootSpec(ui.spec, "glyphs", names) })
        return true
      } : undefined,
      fitBounds: (bounds, options) => {
        if (!canEdit() || this.draftRevision !== cameraRevision || !bounds.every(Number.isFinite)) return
        const [, south, , north] = bounds
        if (south >= -90 && south <= north && north <= 90)
          this.getMapLibreMap()?.fitBounds(bounds, { padding: 40, maxZoom: 20, ...options })
      },
    }
  }

  assertCartographyRevision = (expectedRevision: unknown, restoring = false) => {
    const ui = this.uiStore.getState()
    if (
      this.isUnmounted ||
      (this.storage?.edits && !this.storage.isCurrent()) ||
      !this.state.loaded ||
      (!this.state.mapTool && !this.state.toolsOpen) ||
      (this.state.historyPreview && !restoring) ||
      ui.remoteSaving ||
      ui.loadFailed ||
      (!restoring && ui.errors.length) ||
      (restoring && (this.state.assistantBusy || this.saving)) ||
      Object.keys(ui.draftErrors).length
    )
      throw new Error(i18n.t("AI_EDITOR_NOT_READY: Please wait for loading or saving to finish, or fix style errors."))
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision !== this.draftRevision)
      throw new Error(i18n.t("AI_REVISION_CONFLICT: The draft has changed. Please reload the current layers and try again."))
  }

  applyCartography = async (args: Record<string, unknown>) => {
    this.assertCartographyRevision(args.expectedRevision)
    if (
      typeof args.intentSummary !== "string" ||
      !args.intentSummary.trim() ||
      args.intentSummary.length > 500
    )
      throw new Error(i18n.t("AI_INVALID_INPUT: Missing change description."))
    const session = this.ai
    const { applyAIStyle } = await import("../lib/ai-style").catch((cause) => {
      throw new Error(i18n.t("Could not load the style editor. Please retry."), { cause })
    })
    this.assertCartographyRevision(args.expectedRevision)
    if (args.signal instanceof AbortSignal) args.signal.throwIfAborted()
    if (!session.isCurrent()) throw new Error(i18n.t("AI_SESSION_CHANGED: The session has changed. Please send again."))
    const current = this.getDesignSnapshot().style
    const result = applyAIStyle(current, args.transaction)
    if (result.changed) this.onStyleChanged(result.style, { validatedStyle: result.style, editSource: "ai" })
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
    target?: EditRevision,
  ) => {
    // Reuse the same revision/readiness guard before accepting a manual code edit or restore.
    this.assertCartographyRevision(expectedRevision, restoring)
    if (validateDocument(value).length || JSON.stringify(value).length > 4 * 1024 * 1024)
      throw new Error(i18n.t("AI_STYLE_INVALID: Style failed validation."))
    if (restoring) {
      const preview = this.state.historyPreview
      const confirmed = await this.props.confirm({
        title: i18n.t("Restore as new draft?"),
        description: i18n.t("This will replace the current edits with the selected version. You can undo to return to the current version."),
        confirmText: i18n.t("Restore"),
        cancelText: i18n.t("Cancel"),
      })
      if (!confirmed || this.state.historyPreview !== preview) return
      this.assertCartographyRevision(expectedRevision, true)
    }
    if (this.draftRevision !== expectedRevision) throw new Error("AI_REVISION_CONFLICT")
    this.onStyleChanged(
      { ...value, id: this.getDesignSnapshot().style.id },
      { restoreHistory: restoring, editSource: restoring ? "restore" : "manual", editTarget: target },
    )
    this.setState({ historyPreview: undefined })
  }

  previewRevision = (index: number | null) => {
    if (index !== null && this.revisionStore.entries[index]?.invalid) return
    this.setState({
      historyPreview: index === null ? undefined : this.revisionStore.at(index),
      historyPreviewIndex: index ?? undefined,
    })
  }

  onRedo = () => {
    if (this.state.historyPreview || this.state.assistantBusy) return
    if (this.revisionStore.currentIdx >= this.revisionStore.length - 1) return
    if (this.storage?.edits && !this.storage.isCurrent()) return
    const activeStyle = this.revisionStore.redo()
    if (activeStyle) this.onStyleChanged(activeStyle, {
      addRevision: false, editSource: "redo", editTarget: this.revisionStore.target,
    })
  }

  private reconcileLayerSelection(next: StyleSpecificationWithId) {
    const ui = this.uiStore.getState()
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

  // Row and folder actions address the editable list. Map selections, layer
  // edits and validation use indices in the complete MapLibre layer array.
  private listIndex(index: number) {
    return editableLayers(this.state.mapStyle.layers).row(index)
  }

  private styleIndex(row: number) {
    return editableLayers(this.state.mapStyle.layers).paint(row)
  }

  private selectRow = (row: number) => this.onLayerSelect(this.styleIndex(row))
  private deleteRow = (row: number) => this.onLayerDestroy(this.styleIndex(row))
  private copyRow = (row: number) => this.onLayerCopy(this.styleIndex(row))
  private toggleRow = (row: number) => this.onLayerVisibilityToggle(this.styleIndex(row))
  private fileFromEditor = (index: number, name?: string) => this.onLayerFile(this.listIndex(index), name)
  private moveFromEditor = ({ oldIndex, newIndex }: { oldIndex: number; newIndex: number }) => {
    const row = this.listIndex(oldIndex)
    this.onMoveLayer({ oldIndex: row, newIndex: row + newIndex - oldIndex })
  }

  onLayerFile = (index: number, name?: string) => {
    const { metadata } = this.state.mapStyle
    const { layers } = editableLayers(this.state.mapStyle.layers)
    const next = fileIntoFolder(layers, readFolders(metadata, layers), index, name)
    this.onLayersChange(next.layers, next.folders)
  }

  onMoveLayer = (move: { oldIndex: number; newIndex: number }) => {
    const { metadata } = this.state.mapStyle
    const { layers } = editableLayers(this.state.mapStyle.layers)
    const oldIndex = Math.max(0, Math.min(move.oldIndex, layers.length - 1))
    const newIndex = Math.max(0, Math.min(move.newIndex, layers.length - 1))
    if (oldIndex === newIndex || !Number.isInteger(oldIndex) || !Number.isInteger(newIndex)) return

    const folders = readFolders(metadata, layers)
    if (folders.length) {
      const next = dropLayer(layers, folders, oldIndex, newIndex, newIndex > oldIndex)
      if (next) this.onLayersChange(next.layers, next.folders)
      return
    }
    const reordered = layers.slice()
    const [layer] = reordered.splice(oldIndex, 1)
    reordered.splice(newIndex, 0, layer)
    this.onLayersChange(reordered)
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
    const folders = readFolders(this.state.mapStyle.metadata, editableLayers(this.state.mapStyle.layers).layers)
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
    const ui = this.uiStore.getState()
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
    if (this.state.mapTool || this.uiStore.getState().selectedLayerIndex !== index) return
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
    this.setState({ layerPreview: syncEditedLayer(mapStyle, { ...mapStyle, layers }, index) })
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
    this.uiStore.getState().setMapState(newState)
    this.setStateInUrl()
  }

  openStyle = (styleObj: StyleSpecificationWithId, fileHandle?: FileSystemFileHandle) => {
    if (this.initializing || this.isUnmounted || this.readOnlyPreview) return
    const ui = this.uiStore.getState()
    try {
      styleObj = prepareImport(parseImportedStyle(styleObj), this.state.mapStyle.id)
    } catch (error) {
      ui.setInfos([i18n.t("Failed to open style. {{message}}", { message: String(error) })])
      return
    }
    this.ai.setState({ ...emptyConversation, histories: new globalThis.Map(), settings: false, approval: "ask" })
    if (this.state.mapTool === "ai") this.setMapTool(null)
    if (this.pendingDraft) void this.flushPendingDraft()
    ui.setFileHandle(fileHandle ?? null)
    ui.clearSelectedLayer()
    this.onStyleChanged(styleObj)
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
    const current = this.uiStore.getState()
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
        const resource = url.startsWith("pmtiles://") ? undefined : await this.metadataRequest()?.(url, "Source")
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

  onMapChange = (mapView: {
    zoom: number
    center: {
      lng: number
      lat: number
    }
  }) => {
    this.uiStore.getState().setMapView(mapView)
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

  handleSourcesResolved = (sources: StyleSpecification["sources"]) => {
    // The runtime serializes expanded TileJSON, while the editable source still has its URL.
    this.layerWatcher.setSourceDefinitions(Object.fromEntries(
      Object.entries(sources).filter(([, source]) => source.type === "vector"),
    ))
  }

  handleMapDataChange = (e: { map: Map | null }) => {
    if (!e.map || e.map !== this.getMapLibreMap()) return
    this.layerWatcher.analyzeMap(e.map)
  }

  handleMapLoaded = (map: Map) => {
    if (this.isUnmounted) return
    this.mapInstance = map
    this.forceUpdate()
  }

  handleMapRemoved = (map: Map) => {
    if (this.mapInstance !== map) return
    this.layerWatcher.dispose()
    this.mapInstance = null
    if (!this.isUnmounted) this.forceUpdate()
  }

  mapRenderer() {
    const { mapStyle, dirtyMapStyle } = this.state
    const uiState = this.uiStore.getState()
    const displayedMapStyle = this.state.historyPreview || dirtyMapStyle || this.state.layerPreview || mapStyle

    const mapProps = {
      placeSearch: this.props.host?.services?.placeSearch,
      searchScope: this.props.host?.services?.placeSearch?.scopeKey?.(),
      rendering: this.props.host?.rendering,
      renderGeneration: this.renderGeneration,
      mapStyle: displayedMapStyle,
      documentId: this.state.loaded && !dirtyMapStyle && !this.state.historyPreview ? mapStyle.id : undefined,
      replaceAccessTokens: this.replaceMapAccessTokens,
      onMapLoaded: this.handleMapLoaded,
      onMapRemoved: this.handleMapRemoved,
    }

    const MapView = this.props.host?.rendering?.MapView ?? MapMaplibreGl

    const mapElement = (
      <MapView
        {...mapProps}
        onDataChange={this.handleMapDataChange}
        onSourcesResolved={displayedMapStyle === mapStyle ? this.handleSourcesResolved : undefined}
        onChange={this.onMapChange}
        options={this.props.shortcutRoot ? { ...uiState.maplibreGlDebugOptions, hash: false } : uiState.maplibreGlDebugOptions}
        inspectModeEnabled={uiState.mapState === "inspect"}
        designMode={!!this.state.mapTool}
        onLayerSelect={displayedMapStyle === mapStyle ? this.onLayerSelect : (index) => {
          const selected = displayedMapStyle.layers[index]
          if (!selected) return
          const current = this.state.mapStyle.layers.findIndex(layer => layer.id === selected.id)
          if (current !== -1) this.onLayerSelect(current)
        }}
        projectionType={
          typeof displayedMapStyle.projection?.type === "string"
            ? displayedMapStyle.projection.type
            : undefined
        }
        onProjectionChange={this.onProjectionChange}
      />
    )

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
          <div className="absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-body-sm text-popover-foreground shadow-map-float">
            <IconHistory className="size-4 text-primary" />
            {i18n.t("Read-only preview")} · {this.edits ? i18n.t("History version") : i18n.t("Draft {{number}}", { number: (this.state.historyPreviewIndex ?? 0) + 1 })}
            <Button size="xs" variant="secondary" onClick={() => this.setState({ historyPreview: undefined })}>{i18n.t("Return to current")}</Button>
          </div>
        )}
      </div>
    )
  }

  setStateInUrl = () => {
    if (this.props.shortcutRoot) return
    const { mapStyle } = this.state
    const { mapState, isOpen, selectedLayerIndex } = this.uiStore.getState()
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
    if (this.props.shortcutRoot) return
    const url = new URL(location.href)
    const modalParam = url.searchParams.get("modal")
    const uiState = this.uiStore.getState()

    if (modalParam) {
      for (const modal of modalParam.split(",")) {
        if (isModalType(modal)) uiState.setModal(modal, true)
      }
    }

    const view = url.searchParams.get("view")
    if (view && isMapState(view)) uiState.setMapState(view)

    const match = /^(-|-?\d+)~(\d+)$/.exec(url.searchParams.get("layer") ?? "")
    if (!match || (match[1] !== "-" && match[1] !== String(getCachedStyleHash(mapStyle)))) return
    const index = Number(match[2])
    const list = editableLayers(mapStyle.layers)
    const selected = list.paint(list.row(index))
    const layer = mapStyle.layers[selected]
    if (layer) uiState.setSelectedLayer(selected, layer.id)
  }

  onLayerSelect = (index: number) => {
    const ui = this.uiStore.getState()
    const layers = this.state.mapStyle.layers
    const list = editableLayers(layers)
    index = list.paint(list.row(index))
    const layer = layers[index]
    if (!layer) return
    if (this.state.layerPreview) this.setState({ layerPreview: undefined })
    ui.setActiveSideView("layers")
    ui.setSelectedLayer(index, layer.id)
    this.setStateInUrl()
  }

  onLayerClose = () => {
    if (this.state.layerPreview) this.setState({ layerPreview: undefined })
    this.uiStore.getState().clearSelectedLayer()
    this.setStateInUrl()
  }

  setModal(modalName: ModalTypes, value: boolean) {
    this.uiStore.getState().setModal(modalName, value)
    this.setStateInUrl()
  }

  onChangeMaplibreGlDebug = (key: string, checked: boolean) => {
    const uiState = this.uiStore.getState()
    uiState.setMaplibreGlDebugOption(key as keyof typeof uiState.maplibreGlDebugOptions, checked)
  }

  render() {
    const { mapStyle } = this.state
    const uiState = this.uiStore.getState()
    const { host } = this.props
    const assistant = host?.services?.cartography ? undefined : host?.ui?.assistant
    const notes = this.storage?.notes ? undefined : host?.document?.notes
    const generation = this.noteGeneration
    // A lock may be granted after switching away and back to the same storage key.
    const noteHost = notes && {
      noteKey: () => this.isUnmounted || generation !== this.noteGeneration ? null : notes.noteKey(),
      readNotes: notes.readNotes?.bind(notes),
    }
    if (uiState.openFailed && host) {
      return host.ui?.loadError?.(this) ?? <Alert variant="destructive">{uiState.infos[0]}</Alert>
    }
    const {
      isOpen,
      sources,
      errors,
      selectedLayerIndex,
      activeSideView,
      mapView,
      maplibreGlDebugOptions,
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
    const list = editableLayers(mapStyle.layers)
    const editorFolders = selectedLayerIndex === null ? undefined : this.editorFolders(mapStyle.metadata, list.layers)
    const selectedRow = list.row(selectedLayerIndex ?? -1)
    const maplibreDebugFlags = {
      showTileBoundaries: maplibreGlDebugOptions.showTileBoundaries,
      showCollisionBoxes: maplibreGlDebugOptions.showCollisionBoxes,
      showOverdrawInspector: maplibreGlDebugOptions.showOverdrawInspector,
    }

    const projectPicker = (view: keyof typeof resourcePanels) => {
      const render = host?.resources?.[view]?.select
      return render && { render, context: this.resourceContext(view) }
    }
    const sidePanelContent = (() => {
      switch (activeSideView) {
        case "settings":
          return (
            <SettingsPanel
              hidePlaceSearch={!!host?.services?.placeSearch}
              mapStyle={mapStyle}
              onUseCurrentView={this.getMapLibreMap() ? this.applyCurrentView : undefined}
              onStyleChanged={this.onStyleChanged}
            />
          )
        case "layers":
          return (
            <LayerList
              onLayerFile={this.onLayerFile}
              metadata={mapStyle.metadata}
              onMoveLayer={this.onMoveLayer}
              onLayerDestroy={this.deleteRow}
              onLayerCopy={this.copyRow}
              onLayerVisibilityToggle={this.toggleRow}
              onLayersChange={this.onLayersChange}
              onLayerSelect={this.selectRow}
              selectedLayerIndex={selectedRow}
              layers={list.layers}
              sources={sources}
              errors={!errors.length || list.layers === mapStyle.layers ? errors : errors.map(error => error.parsed ? {
                ...error, parsed: { ...error.parsed, data: { ...error.parsed.data, index: list.row(error.parsed.data.index) } },
              } : error)}
            />
          )
        case "codeEditor":
          return null
        default: {
          const ResourcePanel = resourcePanels[activeSideView]
          const project = activeSideView === "sources" ? undefined : projectPicker(activeSideView)
          const labels = activeSideView === "sources" ? host?.resources?.sources?.labels : undefined
          return (
            <ResourcePanel
              sourceLabels={typeof labels === "function" ? labels(this.resourceContext("sources").style.sources) : labels}
              project={project}
              libraryImport={activeSideView === "styles" && host?.resources?.styles?.import ? {
                context: project?.context ?? this.resourceContext("styles"), render: host?.resources?.styles?.import,
              } : undefined}
              styleLibrarySave={activeSideView === "styles" ? host?.resources?.styles?.save : undefined}
              mapStyle={mapStyle}
              onStyleChanged={this.onStyleChanged}
              onRetryMetadata={this.retrySourceMetadata}
            />
          )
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
          project={activeSideView === "sources" ? projectPicker("sources") : undefined}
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
          mapView={mapView}
          isOpen={isOpen.debug}
          onOpenToggle={() => this.toggleModal("debug")}
          maplibreGlDebugOptions={maplibreDebugFlags}
          onChangeMaplibreGlDebug={this.onChangeMaplibreGlDebug}
        />
      ) : null,
    ]

    const toolbarContext: WorkbenchToolbarContext = {
      style: mapStyle,
      canEdit: this.state.loaded && !this.readOnlyPreview,
      editor: this,
    }

    return (
      <AppLayout
        storage={this.storage}
        embedded={!!this.props.shortcutRoot}
        loading={!this.state.loaded}
        toolbar={
          <AppToolbar
            mapStyle={mapStyle}
            primaryAction={host?.ui?.toolbar?.primary?.(toolbarContext)}
            moreActions={host?.ui?.toolbar?.more?.(toolbarContext)}
            onStyleNameChange={this.handleStyleNameChange}
            previewing={!this.state.loaded || this.readOnlyPreview}
            onTogglePanels={this.state.mapTool ? () => {
              this.setMapTool(null)
              uiState.setPanelsVisible(false)
            } : undefined}
            onSave={this.handleSaveStyle}
            onExportJson={this.handleExport}
            onExportPng={this.handleExportPng}
            exportPngDisabled={!this.getMapLibreMap() || !!this.state.exportingPng}
            saveDisabled={
              !this.state.loaded || !!this.state.assistantBusy ||
              this.uiStore.getState().remoteSaving ||
              !!this.state.historyPreview ||
              this.pickingPreview ||
              errors.length > 0 ||
              Object.keys(this.uiStore.getState().draftErrors).length > 0 ||
              this.uiStore.getState().loadFailed
            }
            saveStatus={this.state.saveStatus}
            saveTime={this.state.saveTime}
            onToggleModal={this.toggleModal}
          >
            <div className="flex shrink-0 items-center gap-0 @min-[40rem]/workbench:mx-1 @min-[40rem]/workbench:gap-1 @min-[64rem]/workbench:mx-3">
              <ToggleGroup
                aria-label={i18n.t("Map tools")}
                spacing={1}
                surface="muted"
                size="toolbar"
                value={this.state.mapTool ? [this.state.mapTool] : []}
                onValueChange={([next]) => this.setMapTool(mapTools.find(([key]) => key === next)?.[0] ?? null)}
              >
                {mapTools.map(([key, label, Icon]) => {
                  if (key === "ai" && assistant) return null
                  const translatedLabel = i18n.t(label)
                  return (
                    <ToggleGroupItem key={key} value={key} aria-label={translatedLabel}
                      title={translatedLabel}
                      disabled={key !== this.state.mapTool && !!Object.keys(uiState.draftErrors).length}>
                      <Icon size={14} stroke={1.75} />
                      <span className="hidden @min-[80rem]/workbench:inline">{translatedLabel}</span>
                    </ToggleGroupItem>
                  )
                })}
              </ToggleGroup>
              {assistant && (
                <Button variant="subtle" size="sm" aria-pressed={!!this.state.toolsOpen}
                  onClick={() => this.setState(({ toolsOpen }) => ({
                    toolsOpen: !toolsOpen, editingMode: toolsOpen ? "manual" : "tools",
                    mapTool: null, historyPreview: undefined, layerPreview: undefined,
                  }))}>
                  {host?.ui?.toolsLabel ?? i18n.t("AI Cartography")}
                </Button>
              )}
              <Tooltip content={`${i18n.t("Inspect properties")} (I)`} side="bottom">
                <Button
                  variant="subtle"
                  size="toolbar"
                  aria-label={i18n.t("Inspect properties")}
                  aria-pressed={mapState === "inspect"}
                  onClick={this.toggleInspect}
                >
                  <IconListDetails data-icon="inline-start" stroke={1.75} />
                  <span className="hidden @min-[80rem]/workbench:inline">{i18n.t("Inspect properties")}</span>
                </Button>
              </Tooltip>
              <Separator orientation="vertical" className="mx-1 hidden h-4 @min-[40rem]/workbench:block" />
              <Tooltip content={i18n.t("Undo style change")} side="bottom">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={i18n.t("Undo style change")}
                  disabled={
                    this.revisionStore.currentIdx <= 0 ||
                    !!this.state.historyPreview || !!this.state.assistantBusy ||
                    uiState.remoteSaving
                  }
                  onClick={this.onUndo}
                >
                  <IconArrowBackUp size={14} stroke={1.75} />
                </Button>
              </Tooltip>
              <Tooltip content={i18n.t("Redo style change")} side="bottom">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={i18n.t("Redo style change")}
                  disabled={
                    this.revisionStore.currentIdx >= this.revisionStore.length - 1 ||
                    !!this.state.historyPreview || !!this.state.assistantBusy ||
                    uiState.remoteSaving
                  }
                  onClick={this.onRedo}
                >
                  <IconArrowForwardUp size={14} stroke={1.75} />
                </Button>
              </Tooltip>
            </div>
          </AppToolbar>
        }
        assistant={assistant?.(this)}
        toolKind={currentTool?.[0]}
        toolPanel={currentTool ? (
          <section aria-label={i18n.t("{{tool}} panel", { tool: i18n.t(currentTool[1]) })} className="flex h-full min-h-0 flex-col bg-card">
            <header className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3">
              <h2 className="m-0! flex items-center gap-2 text-body-md-strong">
                {React.createElement(currentTool[2], { size: 16, stroke: 1.75, className: "text-primary" })}
                {i18n.t(currentTool[1])}
              </h2>
              <Tooltip content={i18n.t("Close map tools (Esc)")} side="left">
                <Button size="icon-xs" variant="ghost" aria-label={i18n.t("Close map tools")}
                  onClick={() => this.setMapTool(null)}><IconX /></Button>
              </Tooltip>
            </header>
            {currentTool[0] === "history" && this.storage?.edits ? (
              <WorkbenchHistory
                client={this.storage.edits}
                documentId={mapStyle.id}
                currentId={this.storage.currentRevisionId}
                preview={this.state.historyPreview}
                busy={uiState.remoteSaving || !!this.state.assistantBusy || !this.storage.isCurrent()}
                canRestore={this.state.loaded && !uiState.loadFailed && !Object.keys(uiState.draftErrors).length}
                onPreview={historyPreview => this.setState({ historyPreview })}
                onRestore={(value, revision) => this.replaceCartography(value, this.draftRevision, true, revision)}
                onError={error => uiState.setInfos([String(error)])}
              />
            ) : currentTool[0] === "ai" ? (
              <ConfirmProvider key={generation + "-" + this.aiGeneration}>
                <AICartographyPanel
                  noteHost={noteHost}
                  session={this.ai}
                  ensureOwner={this.storage?.notes ? undefined : () => this.styleStore?.ensureNoteOwner?.(this.getDesignSnapshot().style)}
                  ready={this.state.loaded && !uiState.remoteSaving && !uiState.loadFailed &&
                    !errors.length && !Object.keys(uiState.draftErrors).length}
                  getSnapshot={this.getDesignSnapshot}
                  map={this.getMapLibreMap()}
                  apply={this.applyCartography}
                  onBusyChange={this.setAssistantBusy}
                />
              </ConfirmProvider>
            ) : (
              <MapDesignTools
                key={currentTool[0] + generation}
                {...noteHost}
                onPrompt={!assistant || host?.ui?.onPrompt ? this.openAI : undefined}
                attachedNotes={this.ai.getState().notes}
                onNotesChanged={(saved) => this.ai.setState(({ notes }) => ({
                  notes: notes.flatMap(note => saved.filter(item => item.id === note.id)),
                }))}
                tab={currentTool[0]}
                busy={uiState.remoteSaving || !!this.state.assistantBusy}
                canRestore={this.state.loaded && !uiState.loadFailed && !Object.keys(uiState.draftErrors).length}
                ready={
                  this.state.loaded &&
                  !this.state.historyPreview &&
                  !uiState.loadFailed &&
                  !errors.length &&
                  !Object.keys(uiState.draftErrors).length
                }
                ensureNoteOwner={this.storage?.notes ? undefined : (document) => this.styleStore?.ensureNoteOwner?.(document)}
                getSnapshot={this.getDesignSnapshot}
                map={this.getMapLibreMap()}
                history={this.revisionStore.entries}
                previewStyle={this.state.historyPreview}
                historyIndex={this.revisionStore.currentIdx}
                previewIndex={this.state.historyPreview ? this.state.historyPreviewIndex ?? null : null}
                onPreview={this.previewRevision}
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
              styleMetadata={mapStyle.metadata}
              onFile={this.fileFromEditor}
              onLayerPreview={this.onLayerPreview}
              onLayerChanged={this.onLayerChanged}
              sources={sources}
              spec={spec}
              onLayerIdChange={this.onLayerIdChange}
              onLayerDestroy={this.onLayerDestroy}
              isFirstLayer={selectedRow === 0}
              isLastLayer={selectedRow === list.layers.length - 1}
              onMoveLayer={this.moveFromEditor}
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
  useTranslation()
  const confirm = useConfirm()
  const [uiStore] = React.useState(() => props.uiStore ?? createEditorUiStore())
  return (
    <EditorUiContext.Provider value={uiStore}>
      <App {...props} uiStore={uiStore} confirm={confirm} />
    </EditorUiContext.Provider>
  )
}
