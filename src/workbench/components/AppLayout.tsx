import { useEditorUiStore } from "../lib/store/editor-ui-store"
import type { MapTool } from "./MapDesignTools"
import React from "react"
import { PanelResizeHandle, panels, readPanelWidth, type Panel } from "./PanelResizeHandle"
import { useTranslation } from "react-i18next"
import { cn } from "../lib/utils"

type AppLayoutInternalProps = {
  toolbar: React.ReactElement
  iconRail?: React.ReactElement
  layerList: React.ReactElement
  listWidth?: "default" | "wide" | "extra-wide"
  listClassName?: string
  layerEditor?: React.ReactElement
  codeEditor?: React.ReactElement
  map: React.ReactElement
  modals?: React.ReactNode
  assistant?: React.ReactElement
  toolKind?: MapTool | "ai"
  toolPanel?: React.ReactElement
}

const AppLayout: React.FC<AppLayoutInternalProps> = ({
  toolbar,
  iconRail,
  layerList,
  listWidth = "default",
  listClassName = "",
  layerEditor,
  codeEditor,
  map,
  modals,
  assistant,
  toolKind,
  toolPanel,
}) => {
  const { i18n } = useTranslation()
  const panelsVisible = useEditorUiStore((state) => state.panelsVisible)
  const view = useEditorUiStore((state) => state.activeSideView)
  const showingLayers = view === "layers"
  const mapPanel = React.useRef<HTMLDivElement>(null)
  const listPanel = React.useRef<HTMLDivElement>(null)
  const rightPanel = React.useRef<HTMLDivElement>(null)
  const editorPanel = React.useRef<HTMLDivElement>(null)
  const [widths, setWidths] = React.useState(() =>
    Object.fromEntries(Object.keys(panels).map(key => [key, readPanelWidth(key as Panel)])),
  )
  const resize = (kind: Panel, width: number | null) => {
    setWidths(previous => ({ ...previous, [kind]: width }))
  }
  const kind = codeEditor ? "codeEditor" : view === "layers" ? "list" : view
  const width = widths[kind]
  const toolWidth = toolKind ? widths[toolKind] : null
  const editorWidth = widths.editor
  const customWidth = width !== null
  const dir = i18n.dir()
  React.useEffect(() => {
    document.body.dir = dir
  }, [dir])
  return (
    <div lang={i18n.resolvedLanguage || i18n.language} className="mapseek-workbench font-sans text-body-md text-foreground">
      {toolbar}
      <div className="fixed inset-x-0 top-12 bottom-0 z-10 flex flex-col overflow-hidden bg-background sm:flex-row">
        <div className={panelsVisible && !toolPanel ? "flex h-3/5 min-h-72 border-t border-border sm:contents" : "hidden"}>
          {iconRail}
          <div
            ref={listPanel}
            style={customWidth ? { "--side-panel-width": width + "px" } as React.CSSProperties : undefined}
            className={cn(
              "relative flex min-h-0 min-w-0 flex-1 flex-col border-e border-border bg-card sm:flex-initial",
              listWidth === "default" && !customWidth && "sm:w-60",
              listWidth === "wide" && !customWidth && "sm:w-panel-wide",
              (codeEditor || listWidth === "extra-wide") && !customWidth && "sm:w-panel-code sm:max-w-1/2",
              layerEditor && showingLayers && !codeEditor && ["hidden lg:flex", !customWidth && "lg:w-52 xl:w-56"],
              kind === "list" ? "sm:min-w-52" : "sm:min-w-70",
              customWidth && "sm:w-(--side-panel-width)",
              listClassName,
            )}
          >
            {codeEditor ?? layerList}
            <PanelResizeHandle key={kind} kind={kind} panel={listPanel} mapPanel={mapPanel}
              rtl={dir === "rtl"} onChange={next => resize(kind, next)} />
          </div>
          {layerEditor && !codeEditor && (
            <div
              ref={editorPanel}
              style={editorWidth === null ? undefined : { "--layer-editor-width": editorWidth + "px" } as React.CSSProperties}
              className={cn(
                "relative flex min-h-0 min-w-0 flex-1 flex-col border-border bg-card sm:min-w-70 sm:flex-initial sm:border-e",
                editorWidth === null ? "sm:w-panel-editor" : "sm:w-(--layer-editor-width)",
                !showingLayers && "hidden lg:flex",
              )}
            >
              {layerEditor}
              <PanelResizeHandle kind="editor" panel={editorPanel} mapPanel={mapPanel} rtl={dir === "rtl"} onChange={next => resize("editor", next)} />
            </div>
          )}
        </div>
        <div ref={mapPanel} className={cn(
          "flex min-h-0 min-w-0 flex-1 overflow-hidden max-sm:order-first",
          panelsVisible && !toolPanel && "sm:min-w-map-canvas",
          toolPanel && "sm:min-w-80",
        )}>{map}</div>
        {toolPanel && (
          <div
            ref={rightPanel}
            style={toolWidth === null ? undefined : { "--tool-width": toolWidth + "px" } as React.CSSProperties}
            className={cn(
              "relative h-tool-panel min-h-0 shrink-0 border-t border-border sm:h-full sm:min-w-80 sm:shrink sm:border-t-0 sm:border-s",
              toolWidth === null ? "sm:w-80 xl:w-88" : "sm:w-(--tool-width)",
            )}
          >
            {toolPanel}
            {toolKind && <PanelResizeHandle key={toolKind} kind={toolKind} startEdge panel={rightPanel}
              mapPanel={mapPanel} rtl={dir === "rtl"} onChange={next => resize(toolKind, next)} />}
          </div>
        )}
      </div>
      {assistant}
      {modals}
    </div>
  )
}
export default AppLayout
