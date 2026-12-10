import { toggleVisibility } from "../lib/layer-visibility"
import React from "react"
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconTools,
  IconAdjustments,
  IconListDetails,
} from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { ToggleGroup, ToggleGroupItem } from "../ui/components/toggle-group"
import { FloatingAssistant } from "../ui/components/floating-assistant"
import MapDesignTools from "./MapDesignTools"
import { applyAIStyle } from "../lib/ai-style"
import { useConfirm, type ConfirmOptions } from "../ui/components/confirm-dialog"
import cloneDeep from "lodash.clonedeep"
import clamp from "lodash.clamp"
import buffer from "buffer"
import get from "lodash.get"
import { arrayMoveMutable } from "array-move"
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
import { RevisionStore } from "../../index"

import MapMaplibreGl from "./MapMaplibreGl"
import MapOpenLayers from "./MapOpenLayers"
import CodeEditor from "./CodeEditor"
import LayerList from "./LayerList"
import LayerEditor from "./LayerEditor"
import { type MapState, type ModalTypes, type SaveStatus } from "./AppToolbar"
import AppToolbar from "./AppToolbar"
import AppLayout from "./AppLayout"
import AppIconRail from "./AppIconRail"
import SourcesPanel from "./SourcesPanel"
import SettingsPanel from "./SettingsPanel"

import i18n from "../i18n"
import EditorFeedback from "./EditorFeedback"
import ModalExport from "./modals/ModalExport"
import ModalSources from "./modals/ModalSources"
import ModalOpen from "./modals/ModalOpen"

type ProjectionShortcut = "globe" | "mercator"
import ModalShortcuts from "./modals/ModalShortcuts"
import ModalDebug from "./modals/ModalDebug"

import { downloadGlyphsMetadata, downloadSpriteMetadata } from "../lib/metadata"
import style from "../lib/style"
import { createStyleStore, type StyleStorage } from "../lib/store/style-store-factory"
import { type AppSideView, useEditorUiStore } from "../lib/store/editor-ui-store"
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

function updateRootSpec(spec: any, fieldName: string, newValues: any) {
  return {
    ...spec,
    $root: {
      ...spec.$root,
      [fieldName]: {
        ...spec.$root[fieldName],
        values: newValues,
      },
    },
  }
}

const styleHashCache = new WeakMap<object, number>()

function getCachedStyleHash(mapStyle: StyleSpecification): number {
  const cached = styleHashCache.get(mapStyle)
  if (cached !== undefined) return cached
  const value = hash(JSON.stringify(mapStyle))
  styleHashCache.set(mapStyle, value)
  return value
}

type AppState = {
  editingMode: "manual" | "tools"
  toolsOpen: boolean
  historyPreview?: StyleSpecificationWithId
  loaded: boolean
  mapStyle: StyleSpecificationWithId
  dirtyMapStyle?: StyleSpecificationWithId
  saveStatus: SaveStatus
  saveTime: string
}

type AppProps = {
  initialStyle?: StyleSpecification
  confirm(options: ConfirmOptions): Promise<boolean>
}

export class App extends React.Component<AppProps, AppState> {
  draftRevision = 0
  revisionStore: RevisionStore<StyleSpecificationWithId>
  styleStore: StyleStorage | null = null
  layerWatcher: LayerWatcher
  fetchSourcesTimer: number | null = null
  fetchSourcesInFlight = false
  fetchSourcesQueued = false
  lastFetchedSourcesKey: string | null = null
  draftSaveTimer: ReturnType<typeof setTimeout> | null = null
  pendingDraft: StyleSpecificationWithId | null = null
  urlStateTimer: ReturnType<typeof setTimeout> | null = null
  fontsRequest = 0
  iconsRequest = 0
  isUnmounted = false
  uiUnsubscribe?: () => void
  mapInstance: Map | null = null
  saving = false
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
  handleBeforeUnload = (event: BeforeUnloadEvent) => {
    this.flushPendingDraft()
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
      editingMode: "manual",
      toolsOpen: false,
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

  handleSaveStyle = async () => {
    const ui = useEditorUiStore.getState()
    if (!this.styleStore || this.saving || this.state.historyPreview) return
    const snapshot = cloneDeep(this.state.mapStyle)
    if (this.mapInstance) {
      const center = this.mapInstance.getCenter()
      snapshot.center = [center.lng, center.lat]
      snapshot.zoom = this.mapInstance.getZoom()
      snapshot.bearing = this.mapInstance.getBearing()
      snapshot.pitch = this.mapInstance.getPitch()
    }
    const errors = validateStyleMin(snapshot)
      .map((error) => error.message)
      .concat(Object.values(ui.draftErrors).flat())
    if (errors.length) {
      ui.setInfos([i18n.t("Fix validation errors before saving."), ...errors])
      this.setState({ saveStatus: "error" })
      return
    }
    // Keep the current camera in the draft and in undo history.
    if (!isEqual(snapshot, this.getDesignSnapshot().style))
      this.onStyleChanged(snapshot, { save: false })
    ui.setRemoteSaving(true)
    this.saving = true
    this.setState({ saveStatus: "saving", mapStyle: snapshot })
    try {
      this.styleStore.save(snapshot)
      this.savedStyle = snapshot
      if (this.draftSaveTimer !== null) {
        globalThis.clearTimeout(this.draftSaveTimer)
        this.draftSaveTimer = null
      }
      this.pendingDraft = null
      this.setState(
        { saveStatus: "success", saveTime: new Date().toLocaleString() },
        this.setStateInUrl,
      )
    } catch (error) {
      if (!this.isUnmounted) this.setState({ saveStatus: "error" })
      ui.setInfos([
        i18n.t("Save failed. Please retry."),
        error instanceof Error ? error.message : String(error),
      ])
    } finally {
      this.saving = false
      ui.setRemoteSaving(false)
    }
  }

  setSideView = (view: AppSideView) => {
    this.setState({ editingMode: "manual", toolsOpen: false, historyPreview: undefined })
    const uiState = useEditorUiStore.getState()
    uiState.setActiveSideView(view)
    if (view !== "layers") {
      uiState.clearSelectedLayer()
      this.setStateInUrl()
    }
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
          if (this.state.editingMode !== "manual") return
          const mapState = useEditorUiStore.getState().mapState
          this.setMapState(mapState === "map" ? "inspect" : "map")
        },
      },
      {
        key: "m",
        handler: () => {
          const canvas = document.querySelector(".maplibregl-canvas") as HTMLCanvasElement | null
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

  handleShortcutKeyUp = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      ;(e.target as HTMLElement).blur()
      document.body.focus()
      return
    }

    if (
      e.defaultPrevented ||
      e.isComposing ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      (e.target as HTMLElement)?.closest?.(
        "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]",
      )
    )
      return

    if (
      useEditorUiStore.getState().isOpen.shortcuts ||
      document.activeElement === document.body ||
      document.activeElement === this.mapInstance?.getCanvas()
    ) {
      const shortcut = this.getKeyboardShortcuts().find((shortcut) => {
        return shortcut.key === e.key.toLowerCase()
      })

      if (shortcut) {
        this.setModal("shortcuts", false)
        shortcut.handler()
      }
    }
  }

  handleKeyPress = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest?.("input, textarea, [contenteditable=true]")) return
    if (navigator.platform.toUpperCase().indexOf("MAC") >= 0) {
      if (e.metaKey && e.shiftKey && e.keyCode === 90) {
        e.preventDefault()
        this.onRedo()
      } else if (e.metaKey && e.keyCode === 90) {
        e.preventDefault()
        this.onUndo()
      }
    } else {
      if (e.ctrlKey && e.keyCode === 90) {
        e.preventDefault()
        this.onUndo()
      } else if (e.ctrlKey && e.keyCode === 89) {
        e.preventDefault()
        this.onRedo()
      }
    }
  }

  async componentDidMount() {
    this.isUnmounted = false
    this.styleStore = await createStyleStore(
      (mapStyle, opts) => {
        if (!this.isUnmounted) this.onStyleChanged(mapStyle, opts)
      },
      async (options) =>
        !this.isUnmounted && (await this.props.confirm(options)) && !this.isUnmounted,
      this.props.initialStyle,
    )
    if (this.isUnmounted) return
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
        next.vectorLayers !== prev.vectorLayers ||
        next.spec !== prev.spec ||
        next.fileHandle !== prev.fileHandle ||
        next.remoteSaving !== prev.remoteSaving ||
        next.loadFailed !== prev.loadFailed ||
        next.draftErrors !== prev.draftErrors ||
        next.maplibreGlDebugOptions !== prev.maplibreGlDebugOptions ||
        next.openlayersDebugOptions !== prev.openlayersDebugOptions ||
        next.infos !== prev.infos ||
        (next.isOpen.debug && next.mapView !== prev.mapView)
      if (shouldRender && !this.isUnmounted) this.forceUpdate()
    })
  }

  componentWillUnmount() {
    this.isUnmounted = true
    window.removeEventListener("beforeunload", this.handleBeforeUnload)
    window.removeEventListener("keydown", this.handleKeyPress)
    document.body.removeEventListener("keyup", this.handleShortcutKeyUp)
    this.uiUnsubscribe?.()
    this.layerWatcher.dispose()
    this.flushPendingDraft()
    if (this.urlStateTimer !== null) {
      globalThis.clearTimeout(this.urlStateTimer)
      this.urlStateTimer = null
    }
    this.fetchSourcesQueued = false
    if (this.fetchSourcesTimer !== null) {
      window.clearTimeout(this.fetchSourcesTimer)
      this.fetchSourcesTimer = null
    }
  }

  flushPendingDraft = () => {
    if (this.draftSaveTimer !== null) {
      globalThis.clearTimeout(this.draftSaveTimer)
      this.draftSaveTimer = null
    }
    if (!this.pendingDraft) return
    const snapshot = this.pendingDraft
    this.pendingDraft = null
    try {
      this.styleStore?.save(snapshot)
    } catch (error) {
      useEditorUiStore
        .getState()
        .setInfos([i18n.t("Local draft could not be saved. Export your changes."), String(error)])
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

  saveStyle(snapshotStyle: StyleSpecificationWithId) {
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
    useEditorUiStore.setState({ fontNames: {} })
    const metadata = this.state.mapStyle.metadata || ({} as any)
    const accessToken = metadata["maputnik:openmaptiles_access_token"] || tokens.openmaptiles
    const glyphUrl =
      typeof urlTemplate === "string" ? urlTemplate.replace("{key}", accessToken) : urlTemplate
    try {
      const fonts = await downloadGlyphsMetadata(glyphUrl)
      if (this.isUnmounted || request !== this.fontsRequest) return
      const uiState = useEditorUiStore.getState()
      uiState.setSpec(updateRootSpec(uiState.spec, "glyphs", fonts))
    } catch (error) {
      if (this.isUnmounted || request !== this.fontsRequest) return
      const ui = useEditorUiStore.getState()
      ui.setSpec(updateRootSpec(ui.spec, "glyphs", []))
      ui.setInfos([i18n.t("Style resources could not be loaded."), String(error)])
    }
  }

  async updateIcons(baseUrl: StyleSpecification["sprite"]) {
    const request = ++this.iconsRequest
    try {
      useEditorUiStore.setState({ spritePreviews: {} })
      const icons = await downloadSpriteMetadata(baseUrl, (spritePreviews) => {
        if (!this.isUnmounted && request === this.iconsRequest)
          useEditorUiStore.setState({ spritePreviews })
      })
      if (this.isUnmounted || request !== this.iconsRequest) return
      const uiState = useEditorUiStore.getState()
      uiState.setSpec(updateRootSpec(uiState.spec, "sprite", icons))
    } catch (error) {
      if (this.isUnmounted || request !== this.iconsRequest) return
      const ui = useEditorUiStore.getState()
      ui.setSpec(updateRootSpec(ui.spec, "sprite", []))
      ui.setInfos([i18n.t("Style resources could not be loaded."), String(error)])
    }
  }

  onChangeMetadataProperty = (property: string, value: any) => {
    // If we're changing renderer reset the map state.
    if (
      property === "maputnik:renderer" &&
      value !== get(this.state.mapStyle, ["metadata", "maputnik:renderer"], "mlgljs")
    ) {
      useEditorUiStore.getState().setMapState("map")
    }

    const changedStyle = {
      ...this.state.mapStyle,
      metadata: {
        ...(this.state.mapStyle as any).metadata,
        [property]: value,
      },
    }

    this.onStyleChanged(changedStyle)
  }

  onStyleChanged = (
    newStyle: StyleSpecificationWithId,
    opts: OnStyleChangedOpts & { restoreHistory?: boolean } = {},
  ): void => {
    if (this.state.historyPreview && !opts.restoreHistory && !opts.initialLoad) return
    if (
      !newStyle ||
      typeof newStyle !== "object" ||
      !Array.isArray(newStyle.layers) ||
      newStyle.layers.some((layer) => !layer || typeof layer !== "object") ||
      !newStyle.sources ||
      typeof newStyle.sources !== "object" ||
      Array.isArray(newStyle.sources)
    ) {
      useEditorUiStore
        .getState()
        .setInfos([i18n.t("A style must contain a sources object and a layers array.")])
      return
    }
    this.draftRevision++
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
    const nextSprite =
      newStyle.sprite && typeof newStyle.sprite === "string"
        ? setFetchAccessToken(newStyle.sprite, newStyle)
        : Array.isArray(newStyle.sprite)
          ? newStyle.sprite.map((sprite) => ({
              ...sprite,
              url: setFetchAccessToken(sprite.url, newStyle) || sprite.url,
            }))
          : newStyle.sprite
    let nextSources = newStyle.sources
    for (const [sourceId, source] of Object.entries(newStyle.sources)) {
      if (source && "url" in source && typeof source.url === "string") {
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

    if (opts.initialLoad) {
      this.savedStyle = cloneDeep(newStyle)
      this.getInitialStateFromUrl(newStyle)
    }

    const errors: ValidationError[] = validateStyleMin(newStyle) || []
    // The validate function doesn't give us errors for duplicate error with
    // empty string for layer.id, manually deal with that here.
    const layerErrors: (Error | ValidationError)[] = []
    if (newStyle && newStyle.layers) {
      const foundLayers = new globalThis.Map()
      newStyle.layers.forEach((layer, index) => {
        if (layer.id === "" && foundLayers.has(layer.id)) {
          const error = new Error(
            `layers[${index}]: duplicate layer id [empty_string], previously used`,
          )
          layerErrors.push(error)
        }
        foundLayers.set(layer.id, true)
      })
    }

    const mappedErrors: MappedError[] = layerErrors.concat(errors).map((error) => {
      // Special case: Duplicate layer id
      const dupMatch = error.message.match(
        /layers\[(\d+)\]: (duplicate layer id "?(.*)"?, previously used)/,
      )
      if (dupMatch) {
        const [, index, message] = dupMatch
        return {
          message: error.message,
          parsed: {
            type: "layer",
            data: {
              index: parseInt(index, 10),
              key: "id",
              message,
            },
          },
        }
      }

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
        (validateStyleMin(this.state.mapStyle).length ? style.emptyStyle : this.state.mapStyle))
      : undefined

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
      this.saveStyle(newStyle)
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
        saveStatus: useEditorUiStore.getState().loadFailed
          ? "error"
          : this.saving
            ? "saving"
            : !this.isStyleUnsaved(newStyle)
              ? "success"
              : "idle",
      },
      () => {
        this.scheduleFetchSources(0)
        this.scheduleSetStateInUrl()
      },
    )
  }

  onUndo = () => {
    if (this.state.historyPreview) return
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
      this.state.editingMode !== "tools" ||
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
    const ui = useEditorUiStore.getState()
    if (
      typeof args.intentSummary !== "string" ||
      !args.intentSummary.trim() ||
      args.intentSummary.length > 500
    )
      throw new Error("AI_INVALID_INPUT：缺少修改说明")
    const current = this.getDesignSnapshot().style
    const result = applyAIStyle(current, args.transaction)
    if (result.changed) {
      const selectedId =
        ui.selectedLayerIndex === null ? null : current.layers[ui.selectedLayerIndex]?.id
      this.onStyleChanged(result.style)
      const selected = result.style.layers.findIndex((layer) => layer.id === selectedId)
      if (selected >= 0) ui.setSelectedLayer(selected, selectedId ?? undefined)
      else ui.clearSelectedLayer()
    }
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
    if (this.state.historyPreview) return
    const activeStyle = this.revisionStore.redo()
    if (activeStyle) this.onStyleChanged(activeStyle, { addRevision: false })
  }

  onMoveLayer = (move: { oldIndex: number; newIndex: number }) => {
    let { oldIndex, newIndex } = move
    let layers = this.state.mapStyle.layers
    oldIndex = clamp(oldIndex, 0, layers.length - 1)
    newIndex = clamp(newIndex, 0, layers.length - 1)
    if (oldIndex === newIndex) return

    const uiState = useEditorUiStore.getState()
    if (oldIndex === uiState.selectedLayerIndex) {
      uiState.setSelectedLayer(newIndex, uiState.selectedLayerOriginalId)
    }

    layers = layers.slice(0)
    arrayMoveMutable(layers, oldIndex, newIndex)
    this.onLayersChange(layers)
  }

  onLayersChange = (changedLayers: LayerSpecification[]) => {
    const changedStyle = {
      ...this.state.mapStyle,
      layers: changedLayers,
    }
    this.onStyleChanged(changedStyle)
  }

  onLayerDestroy = (index: number) => {
    const layers = this.state.mapStyle.layers
    const remainingLayers = layers.slice(0)
    remainingLayers.splice(index, 1)
    this.onLayersChange(remainingLayers)
  }

  onLayerCopy = (index: number) => {
    const layers = this.state.mapStyle.layers
    const changedLayers = layers.slice(0)

    const clonedLayer = cloneDeep(changedLayers[index])
    clonedLayer.id = clonedLayer.id + "-copy"
    changedLayers.splice(index, 0, clonedLayer)
    this.onLayersChange(changedLayers)
  }

  onLayerVisibilityToggle = (index: number) => {
    const layers = this.state.mapStyle.layers
    const changedLayers = layers.slice(0)

    const layer = { ...changedLayers[index] }
    const changedLayout = "layout" in layer ? { ...layer.layout } : {}
    changedLayout.visibility = toggleVisibility(changedLayout.visibility)

    layer.layout = changedLayout
    changedLayers[index] = layer
    this.onLayersChange(changedLayers)
  }

  onLayerIdChange = (index: number, _oldId: string, newId: string) => {
    const changedLayers = this.state.mapStyle.layers.slice(0)
    changedLayers[index] = {
      ...changedLayers[index],
      id: newId,
    }

    this.onLayersChange(changedLayers)
  }

  onLayerChanged = (index: number, layer: LayerSpecification) => {
    const changedLayers = this.state.mapStyle.layers.slice(0)
    changedLayers[index] = layer

    this.onLayersChange(changedLayers)
  }

  setMapState = (newState: MapState) => {
    useEditorUiStore.getState().setMapState(newState)
    this.setStateInUrl()
  }

  setDefaultValues = (styleObj: StyleSpecificationWithId) => {
    const metadata: { [key: string]: string } = styleObj.metadata || ({} as any)
    if (metadata["maputnik:renderer"] === undefined) {
      const changedStyle = {
        ...styleObj,
        metadata: {
          ...(styleObj.metadata as any),
          "maputnik:renderer": "mlgljs",
        },
      }
      return changedStyle
    } else {
      return styleObj
    }
  }

  openStyle = (styleObj: StyleSpecificationWithId, fileHandle?: FileSystemFileHandle) => {
    useEditorUiStore.getState().setFileHandle(fileHandle ?? null)
    styleObj = this.setDefaultValues(styleObj)
    this.onStyleChanged(styleObj)
  }

  private getSourcesFetchKey(mapStyle: StyleSpecificationWithId): string {
    const metadata = (mapStyle.metadata ?? {}) as Record<string, unknown>
    return JSON.stringify({
      sources: mapStyle.sources,
      tokens: {
        openmaptiles: metadata["maputnik:openmaptiles_access_token"],
        thunderforest: metadata["maputnik:thunderforest_access_token"],
        stadia: metadata["maputnik:stadia_access_token"],
        locationiq: metadata["maputnik:locationiq_access_token"],
      },
    })
  }

  async fetchSources() {
    const mapStyle = this.state.mapStyle
    const fetchKey = this.getSourcesFetchKey(mapStyle)
    if (fetchKey === this.lastFetchedSourcesKey) return
    if (this.fetchSourcesInFlight) {
      this.fetchSourcesQueued = true
      return
    }
    this.fetchSourcesInFlight = true
    try {
      const sourceList: {
        [key: string]: SourceSpecification & { layers: string[]; fields?: Record<string, string[]> }
      } = {}
      const uiState = useEditorUiStore.getState()
      for (const key of Object.keys(mapStyle.sources)) {
        const source = mapStyle.sources[key]
        if (source.type !== "vector" || !("url" in source)) {
          sourceList[key] = uiState.sources[key] || {
            ...mapStyle.sources[key],
          }
          if (sourceList[key].layers === undefined) {
            sourceList[key].layers = []
          }
        } else {
          sourceList[key] = {
            type: source.type,
            layers: [],
          }

          let url = source.url

          try {
            url = setFetchAccessToken(url!, mapStyle)
          } catch (err) {
            console.warn("Failed to setFetchAccessToken: ", err)
          }

          const setVectorLayers = (json: any) => {
            if (!Object.prototype.hasOwnProperty.call(json, "vector_layers")) {
              return
            }

            for (const layer of json.vector_layers) {
              sourceList[key].layers.push(layer.id)
              ;(sourceList[key].fields ??= {})[layer.id] = Object.keys(layer.fields ?? {})
            }
          }

          try {
            if (url!.startsWith("pmtiles://")) {
              const json = await new PMTiles(url!.substring(10)).getTileJson("")
              setVectorLayers(json)
            } else {
              const response = await fetch(url!, {
                mode: "cors",
              })
              if (!response.ok) throw new Error(`TileJSON HTTP ${response.status}`)
              const json = await response.json()
              setVectorLayers(json)
            }
          } catch (err) {
            console.error(`Failed to process source for url: '${url}', ${err}`)
          }
        }
      }

      if (this.isUnmounted || mapStyle !== this.state.mapStyle) {
        this.fetchSourcesQueued = true
        return
      }

      this.lastFetchedSourcesKey = fetchKey
      if (!isEqual(uiState.sources, sourceList)) {
        console.debug("Setting sources", sourceList)
        uiState.setSources(sourceList)
      }
    } finally {
      this.fetchSourcesInFlight = false
      if (this.fetchSourcesQueued && !this.isUnmounted) {
        this.fetchSourcesQueued = false
        this.scheduleFetchSources(0)
      }
    }
  }

  scheduleFetchSources = (delayMs = 250) => {
    const fetchKey = this.getSourcesFetchKey(this.state.mapStyle)
    if (fetchKey === this.lastFetchedSourcesKey) return
    if (this.fetchSourcesTimer !== null) {
      window.clearTimeout(this.fetchSourcesTimer)
    }
    this.fetchSourcesTimer = window.setTimeout(() => {
      this.fetchSourcesTimer = null
      this.fetchSources()
    }, delayMs)
  }

  _getRenderer() {
    const metadata: { [key: string]: string } = this.state.mapStyle.metadata || ({} as any)
    return metadata["maputnik:renderer"] || "mlgljs"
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
      ...(changedStyle.projection ?? {}),
      type: projectionType,
    }

    this.onStyleChanged(changedStyle)
  }

  replaceMapAccessTokens = (mapStyle: StyleSpecification) =>
    style.replaceAccessTokens(mapStyle, {
      allowFallback: true,
    })

  handleMapDataChange = (e: { map: Map | null }) => {
    if (!e.map) return
    this.mapInstance = e.map
    this.layerWatcher.analyzeMap(e.map)
    this.scheduleFetchSources()
  }

  handleMapLoaded = (map: unknown) => {
    if (map && typeof map === "object" && "getStyle" in map) {
      this.mapInstance = map as Map
      if (!this.isUnmounted) this.forceUpdate()
    }
  }

  mapRenderer() {
    const { mapStyle, dirtyMapStyle } = this.state
    const uiState = useEditorUiStore.getState()
    const displayedMapStyle = this.state.historyPreview || dirtyMapStyle || mapStyle

    const mapProps = {
      mapStyle: displayedMapStyle,
      replaceAccessTokens: this.replaceMapAccessTokens,
      onDataChange: this.handleMapDataChange,
      onMapLoaded: this.handleMapLoaded,
    }

    const renderer = this._getRenderer()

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
        <MapMaplibreGl
          {...mapProps}
          onChange={this.onMapChange}
          options={uiState.maplibreGlDebugOptions}
          inspectModeEnabled={uiState.mapState === "inspect"}
          designMode={this.state.editingMode === "tools"}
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

    let filterName
    if (uiState.mapState.match(/^filter-/)) {
      filterName = uiState.mapState.replace(/^filter-/, "")
    }
    const elementStyle: { filter?: string } = {}
    if (filterName) {
      elementStyle.filter = `url('#${filterName}')`
    }

    return (
      <div
        style={elementStyle}
        className="maputnik-map__container"
        data-wd-key="maplibre:container"
      >
        {mapElement}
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
    useEditorUiStore.getState().setSelectedLayer(index, this.state.mapStyle.layers[index].id)
    this.setStateInUrl()
  }

  onLayerClose = () => {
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
    const {
      isOpen,
      sources,
      errors,
      selectedLayerIndex,
      activeSideView,
      mapView,
      maplibreGlDebugOptions,
      openlayersDebugOptions,
      vectorLayers,
      spec,
      mapState,
      fileHandle,
    } = uiState
    // -1 means "no layer selected"; LayerList just compares indexes against
    // this value, so it'll render no row as selected. Falling back to 0
    // (the previous behaviour) made `background` keep its highlighted look
    // after the user closed the LayerEditor with the X button, which was
    // misleading — the editor is gone but the list says something is open.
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
              mapStyle={mapStyle}
              onStyleChanged={this.onStyleChanged}
              onChangeMetadataProperty={this.onChangeMetadataProperty}
            />
          )
        case "layers":
          return (
            <LayerList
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
        case "sources":
          return <SourcesPanel mapStyle={mapStyle} onStyleChanged={this.onStyleChanged} />
        case "codeEditor":
          return (
            // @ts-ignore onClose prop removed from component
            <CodeEditor value={mapStyle} onChange={this.onStyleChanged} />
          )
        default:
          return null
      }
    })()

    const modals = [
      <ModalExport
        key="modal-export"
        isOpen={isOpen.export}
        onOpenToggle={() => this.toggleModal("export")}
        mapStyle={mapStyle}
        getMap={() => this.mapInstance}
      />,
      <EditorFeedback
        key="editor-feedback"
        onRetry={this.handleSaveStyle}
        saveFailed={this.state.saveStatus === "error"}
      />,
      <ModalSources
        key="modal-sources"
        isOpen={isOpen.sources}
        onOpenToggle={() => this.toggleModal("sources")}
        mapStyle={mapStyle}
        onStyleChanged={this.onStyleChanged}
      />,
      <ModalOpen
        key="modal-open"
        sampleStyle={this.props.initialStyle}
        isOpen={isOpen.open}
        onOpenToggle={() => this.toggleModal("open")}
        onStyleOpen={this.openStyle}
        fileHandle={fileHandle}
      />,
      <ModalShortcuts
        key="modal-shortcuts"
        isOpen={isOpen.shortcuts}
        onOpenToggle={() => this.toggleModal("shortcuts")}
      />,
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
      />,
    ]

    return (
      <AppLayout
        toolbar={
          <AppToolbar
            mapStyle={mapStyle}
            onStyleNameChange={this.handleStyleNameChange}
            onSave={this.handleSaveStyle}
            onExport={this.handleExport}
            saveDisabled={
              !this.state.loaded ||
              useEditorUiStore.getState().remoteSaving ||
              !!this.state.historyPreview ||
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
            setMapState={this.state.editingMode === "manual" ? this.setMapState : undefined}
            renderer={this._getRenderer()}
          >
            <div className="flex shrink-0 items-center gap-0 sm:mx-1 sm:gap-1 lg:mx-3">
              <ToggleGroup
                aria-label="配图方式"
                spacing={0}
                variant="outline"
                size="sm"
                value={[this.state.editingMode]}
                onValueChange={([next]) => {
                  if (next === "manual") {
                    this.setState({
                      editingMode: "manual",
                      toolsOpen: false,
                      historyPreview: undefined,
                    })
                  } else if (next === "tools") {
                    uiState.setPanelsVisible(true)
                    this.setState({ editingMode: "tools", toolsOpen: true })
                    this.setMapState("map")
                  }
                }}
              >
                <ToggleGroupItem value="manual" aria-label="手动配置">
                  <IconAdjustments size={14} stroke={1.75} />
                  <span className="hidden sm:inline">手动配置</span>
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="tools"
                  aria-label={i18n.t("Map design tools")}
                  onClick={() => {
                    if (this.state.editingMode === "tools" && !this.state.toolsOpen)
                      this.setState({ toolsOpen: true })
                  }}
                  disabled={Object.keys(uiState.draftErrors).length > 0}
                >
                  <IconTools size={14} stroke={1.75} />
                  <span className="hidden sm:inline">{i18n.t("Map design tools")}</span>
                </ToggleGroupItem>
              </ToggleGroup>
              {this.state.editingMode === "manual" && this._getRenderer() === "mlgljs" && (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={i18n.t("Inspect properties")}
                  aria-pressed={mapState === "inspect"}
                  title={`${i18n.t("Inspect properties")} (I)`}
                  onClick={() => this.setMapState(mapState === "inspect" ? "map" : "inspect")}
                >
                  <IconListDetails size={14} stroke={1.75} />
                  <span className="hidden sm:inline">{i18n.t("Inspect properties")}</span>
                </Button>
              )}
              <div className="mx-1 hidden h-4 w-px bg-border sm:block" />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="撤销样式修改"
                disabled={
                  this.revisionStore.currentIdx <= 0 ||
                  !!this.state.historyPreview ||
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
                disabled={
                  this.revisionStore.currentIdx >= this.revisionStore.revisions.length - 1 ||
                  !!this.state.historyPreview ||
                  uiState.remoteSaving
                }
                onClick={this.onRedo}
              >
                <IconArrowForwardUp size={14} stroke={1.75} />
              </Button>
            </div>
          </AppToolbar>
        }
        assistant={
          <FloatingAssistant
            className={
              this.state.toolsOpen
                ? "sm:right-16 sm:bottom-14 sm:max-h-[calc(100dvh-112px)]"
                : "hidden"
            }
            title={i18n.t("Map design tools")}
            open={this.state.toolsOpen}
            onOpenChange={(open) =>
              this.setState({
                toolsOpen: open,
                editingMode: open ? "tools" : "manual",
                historyPreview: open ? this.state.historyPreview : undefined,
              })
            }
          >
            <MapDesignTools
              active={this.state.toolsOpen}
              busy={uiState.remoteSaving}
              ready={
                this.state.loaded &&
                !this.state.historyPreview &&
                !uiState.loadFailed &&
                !errors.length &&
                !Object.keys(uiState.draftErrors).length
              }
              getSnapshot={this.getDesignSnapshot}
              map={this.mapInstance}
              history={this.revisionStore.revisions}
              historyIndex={this.revisionStore.currentIdx}
              previewing={!!this.state.historyPreview}
              onPreview={(index) =>
                this.setState({
                  historyPreview: index === null ? undefined : this.revisionStore.revisions[index],
                })
              }
              replace={this.replaceCartography}
              apply={this.applyCartography}
              onError={(error) => uiState.setInfos([error])}
            />
          </FloatingAssistant>
        }
        iconRail={<AppIconRail onViewChange={(view) => this.setSideView(view)} />}
        layerList={sidePanelContent || <div></div>}
        listClassName={
          activeSideView === "codeEditor"
            ? "maputnik-layout-list--extra-wide"
            : activeSideView !== "layers"
              ? "maputnik-layout-list--wide"
              : ""
        }
        layerEditor={
          selectedLayerIndex !== null &&
          selectedLayerIndex >= 0 &&
          selectedLayerIndex < mapStyle.layers.length ? (
            <LayerEditor
              layer={mapStyle.layers[selectedLayerIndex]}
              layerIndex={selectedLayerIndex}
              onLayerChanged={this.onLayerChanged}
              sources={sources}
              vectorLayers={vectorLayers}
              styleColors={collectStyleColors(mapStyle.layers)}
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
        map={this.mapRenderer()}
        modals={modals}
      />
    )
  }
}

/** Most-used literal colors across the style, for the quick-pick row in the layer editor. */
const styleColorCache = new WeakMap<LayerSpecification[], string[]>()
function collectStyleColors(layers: LayerSpecification[]): string[] {
  const cached = styleColorCache.get(layers)
  if (cached) return cached
  const counts: Record<string, number> = {}
  for (const layer of layers) {
    const paint = (layer.paint ?? {}) as Record<string, unknown>
    for (const [key, value] of Object.entries(paint)) {
      if (key.endsWith("-color") && typeof value === "string") {
        counts[value] = (counts[value] ?? 0) + 1
      }
    }
  }
  const colors = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 16)
    .map(([color]) => color)
  styleColorCache.set(layers, colors)
  return colors
}

export default function ConfirmableApp(props: Omit<React.ComponentProps<typeof App>, "confirm">) {
  const confirm = useConfirm()
  return <App {...props} confirm={confirm} />
}
