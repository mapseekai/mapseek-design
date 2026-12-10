import type { StyleSpecification } from "maplibre-gl"
import { createRoot } from "react-dom/client"
import "./styles/maplibregl.css"
import "./ui/styles/globals.css"
import "./styles/editor-overrides.css"
import "./i18n"
import App from "./components/App"
import { ThemeProvider } from "./ui/components/theme-provider"
import { TooltipProvider } from "./ui/components/tooltip"
import { ConfirmProvider } from "./ui/components/confirm-dialog"

export function mountDesignWorkbench(
  container: HTMLElement,
  initialStyle?: StyleSpecification,
): () => void {
  const root = createRoot(container)
  root.render(
    <ThemeProvider defaultTheme="system" storageKey="theme">
      <TooltipProvider>
        <ConfirmProvider>
          <App initialStyle={initialStyle} />
        </ConfirmProvider>
      </TooltipProvider>
    </ThemeProvider>,
  )
  return () => root.unmount()
}
