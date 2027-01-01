import type { StyleSpecification } from "maplibre-gl"
import { useEffect, useMemo, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import "./styles/maplibregl.css"
import "./ui/styles/globals.css"
import "./styles/editor-overrides.css"
import { setWorkbenchLocale } from "./i18n"
import App, { type WorkbenchHost } from "./components/App"
export type { WorkbenchPlaceSearch, Place as WorkbenchPlace } from "./lib/place-search"
export { setWorkbenchLocale } from "./i18n"
export type { Theme as WorkbenchTheme } from "./ui/components/theme-provider"
export {
  StorageConflict,
  type WorkbenchStorage, type WorkbenchRecords, type WorkbenchSyncControls,
  type StoredRecord, type RecordChange, type RecordPage, type RecordQuery,
  type StorageRequest, type StorageStatus, type WorkbenchFiles,
} from "./lib/workbench-storage"
export { createMemoryRecords } from "./lib/memory-records"
export type { WorkbenchEdit, EditRevision, WorkbenchEditAssociation, WorkbenchSaveContext } from "./lib/workbench-edits"
export type { StyleSpecificationWithId, StyleStorage } from "./lib/definitions"
export type {
  WorkbenchDocument,
  WorkbenchDocumentHost,
  WorkbenchResources,
  WorkbenchServices,
  WorkbenchUI,
  WorkbenchEnvironment,
  WorkbenchHost,
  WorkbenchResourceContext,
  WorkbenchStoreContext,
  WorkbenchToolbarActions,
  WorkbenchToolbarContext,
} from "./components/App"
export type { WorkbenchToolbarMenuItem } from "./components/AppToolbar"
export type { AreaPreset, LinePreset, PointPreset, TextPreset, PresetType, LineStyle } from "./lib/style-preset"
export { addStyleLibrary, parseStyleLibrary, type StyleLibrary, type StylePreset, type StyleLibraryImportContext, type StyleLibrarySaveContext } from "./lib/style-library"
export type { WorkbenchChat } from "./lib/workbench-chat"
export type { WorkbenchBuffer } from "./lib/workbench-buffers"
export type { WorkbenchAnnotation } from "./lib/workbench-annotations"
export type { MapNote, WorkbenchNotes } from "./lib/map-design-notes"
export type { WorkbenchRendering, WorkbenchRenderContext } from "./lib/workbench-rendering"
export {
  browserCartographyHistory,
  type WorkbenchCartography,
  type WorkbenchCartographyModel,
  type WorkbenchCartographyRequest,
} from "./lib/workbench-cartography"
import { ThemeProvider, type Theme as WorkbenchTheme } from "./ui/components/theme-provider"
import { TooltipProvider } from "./ui/components/tooltip"
import { ConfirmProvider } from "./ui/components/confirm-dialog"

let nextRootId = 0

function WorkbenchMountShell({
  scope,
  storageKey,
  initialTheme,
  initialLocale,
  initialStyle,
  host,
}: {
  scope?: HTMLElement
  storageKey?: string
  initialTheme?: WorkbenchTheme
  initialLocale?: string
  initialStyle?: StyleSpecification
  host?: WorkbenchHost
}) {
  const [, setVersion] = useState(0)
  const appListenersRef = useRef(new Set<() => void>())

  const bridgedHost = useMemo<WorkbenchHost | undefined>(() => {
    if (!host?.environment?.subscribe) return host
    return {
      ...host,
      environment: {
        ...host.environment,
        subscribe(listener: () => void) {
          appListenersRef.current.add(listener)
          return () => { appListenersRef.current.delete(listener) }
        },
      },
    }
  }, [host])

  useEffect(() => {
    if (!host?.environment?.subscribe) return
    return host.environment.subscribe(() => {
      for (const listener of appListenersRef.current) listener()
      setVersion((v) => v + 1)
    })
  }, [host])

  const hostTheme = host?.environment?.theme?.() ?? initialTheme
  const hostLocale = host?.environment?.locale?.() ?? initialLocale

  useEffect(() => {
    if (hostLocale) {
      void setWorkbenchLocale(hostLocale)
    }
  }, [hostLocale])

  return (
    <ThemeProvider
      scope={scope}
      theme={hostTheme}
      storageKey={storageKey}
    >
      <TooltipProvider delay={300}>
        <ConfirmProvider>
          <App shortcutRoot={scope} initialStyle={initialStyle} host={bridgedHost} />
        </ConfirmProvider>
      </TooltipProvider>
    </ThemeProvider>
  )
}

/**
 * Embedded by default. Pass a distinct themeStorageKey per host to isolate preferences.
 * Set standalone only when the editor owns the document and its global shortcuts.
 */
export function mountDesignWorkbench(
  container: HTMLElement,
  initialStyle?: StyleSpecification,
  host?: WorkbenchHost,
  {
    standalone = false,
    themeStorageKey,
    theme,
    locale,
  }: {
    standalone?: boolean
    themeStorageKey?: string
    theme?: WorkbenchTheme
    locale?: string
  } = {},
): () => void {
  const root = createRoot(container)
  const scope = standalone ? undefined : container
  const addTabIndex = scope && !scope.hasAttribute("tabindex")
  if (scope) {
    scope.dataset.workbenchRoot = String(++nextRootId)
    if (addTabIndex) scope.tabIndex = -1
  }
  root.render(
    <WorkbenchMountShell
      scope={scope}
      storageKey={themeStorageKey ?? (standalone ? "mapseek-design:theme" : undefined)}
      initialTheme={theme}
      initialLocale={locale}
      initialStyle={initialStyle}
      host={host}
    />,
  )
  return () => {
    root.unmount()
    scope?.removeAttribute("data-workbench-root")
    if (addTabIndex) scope.removeAttribute("tabindex")
  }
}
