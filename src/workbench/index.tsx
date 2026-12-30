import type { StyleSpecification } from "maplibre-gl"
import { createRoot } from "react-dom/client"
import "./styles/maplibregl.css"
import "./ui/styles/globals.css"
import "./styles/editor-overrides.css"
import "./i18n"
import App, { type WorkbenchHost } from "./components/App"
export {
  StorageConflict,
  type WorkbenchStorage, type WorkbenchRecords, type WorkbenchSyncControls,
  type StoredRecord, type RecordChange, type RecordPage, type RecordQuery,
  type StorageRequest, type StorageStatus, type WorkbenchFiles,
} from "./lib/workbench-storage"
export { createMemoryRecords } from "./lib/memory-records"
export type { WorkbenchEdit, EditRevision, WorkbenchEditAssociation, WorkbenchSaveContext } from "./lib/workbench-edits"
export type { StyleSpecificationWithId, StyleStorage } from "./lib/definitions"
export type { AreaPreset, LinePreset, PointPreset, TextPreset, PresetType, LineStyle } from "./lib/style-preset"
export { addStyleLibrary, parseStyleLibrary, type StyleLibrary, type StylePreset, type StyleLibraryImportContext, type StyleLibrarySaveContext } from "./lib/style-library"
export type { WorkbenchDocument, WorkbenchHost, WorkbenchResourceContext, WorkbenchStoreContext } from "./components/App"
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
import { ThemeProvider } from "./ui/components/theme-provider"
import { TooltipProvider } from "./ui/components/tooltip"
import { ConfirmProvider } from "./ui/components/confirm-dialog"

let nextRootId = 0

/**
 * Embedded by default. Pass a distinct themeStorageKey per host to isolate preferences.
 * Set standalone only when the editor owns the document and its global shortcuts.
 */
export function mountDesignWorkbench(
  container: HTMLElement,
  initialStyle?: StyleSpecification,
  host?: WorkbenchHost,
  { standalone = false, themeStorageKey }: { standalone?: boolean; themeStorageKey?: string } = {},
): () => void {
  const root = createRoot(container)
  const scope = standalone ? undefined : container
  const addTabIndex = scope && !scope.hasAttribute("tabindex")
  if (scope) {
    scope.dataset.workbenchRoot = String(++nextRootId)
    if (addTabIndex) scope.tabIndex = -1
  }
  root.render(
    <ThemeProvider
      scope={scope}
      storageKey={themeStorageKey ?? (standalone ? "mapseek-design:theme" : undefined)}
    >
      <TooltipProvider delay={300}>
        <ConfirmProvider>
          <App shortcutRoot={scope} initialStyle={initialStyle} host={host} />
        </ConfirmProvider>
      </TooltipProvider>
    </ThemeProvider>,
  )
  return () => {
    root.unmount()
    scope?.removeAttribute("data-workbench-root")
    if (addTabIndex) scope.removeAttribute("tabindex")
  }
}
