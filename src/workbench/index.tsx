import type { StyleSpecification } from "maplibre-gl"
import { createRoot } from "react-dom/client"
import "./styles/maplibregl.css"
import "./ui/styles/globals.css"
import "./styles/editor-overrides.css"
import "./i18n"
import App, { type WorkbenchHost } from "./components/App"
export type { WorkbenchHost }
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
