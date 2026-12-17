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

export function mountDesignWorkbench(
  container: HTMLElement,
  initialStyle?: StyleSpecification,
  host?: WorkbenchHost,
): () => void {
  const root = createRoot(container)
  root.render(
    <ThemeProvider defaultTheme="system" storageKey="theme">
      <TooltipProvider>
        <ConfirmProvider>
          <App initialStyle={initialStyle} host={host} />
        </ConfirmProvider>
      </TooltipProvider>
    </ThemeProvider>,
  )
  return () => root.unmount()
}
