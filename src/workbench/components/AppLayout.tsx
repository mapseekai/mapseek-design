import { StorageIndicator } from "./StorageIndicator"
import { WorkbenchBuffers } from "./WorkbenchBuffers"
import { WorkbenchStorageContext, type StorageSession } from "../lib/workbench-storage"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import type { MapTool } from "./MapDesignTools"
import React from "react"
import { PanelResizeHandle, panels, readPanelWidth, type Panel } from "./PanelResizeHandle"
import { useTranslation } from "react-i18next"
import { cn } from "../lib/utils"

type AppLayoutInternalProps = {
  storage?: StorageSession
  embedded?: boolean
  loading?: boolean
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
  storage,
  embedded = false,
  loading = false,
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
  const content = (
    <div
      lang={i18n.resolvedLanguage || i18n.language}
      dir={dir}
      data-standalone={embedded ? undefined : ""}
      inert={loading}
      aria-busy={loading}
      className={cn(
        "mapseek-workbench @container/workbench isolate overflow-hidden font-sans text-body-md text-foreground",
        embedded ? "relative size-full" : "fixed inset-0",
      )}
    >
      {toolbar}
      <div className="absolute inset-x-0 top-12 bottom-0 z-10 flex flex-col overflow-hidden bg-background @min-[40rem]/workbench:flex-row">
        <div className={panelsVisible && !toolPanel ? "flex h-3/5 min-h-0 border-t border-border @min-[40rem]/workbench:contents" : "hidden"}>
          {iconRail}
          <div
            ref={listPanel}
            style={customWidth ? { "--side-panel-width": width + "px" } as React.CSSProperties : undefined}
            className={cn(
              "relative flex min-h-0 min-w-0 flex-1 flex-col border-e border-border bg-card @min-[40rem]/workbench:flex-initial",
              listWidth === "default" && !customWidth && "@min-[40rem]/workbench:w-60",
              listWidth === "wide" && !customWidth && "@min-[40rem]/workbench:w-panel-wide",
              (codeEditor || listWidth === "extra-wide") && !customWidth && "@min-[40rem]/workbench:w-panel-code @min-[40rem]/workbench:max-w-1/2",
              layerEditor && showingLayers && !codeEditor && ["hidden @min-[64rem]/workbench:flex", !customWidth && "@min-[64rem]/workbench:w-52 @min-[80rem]/workbench:w-56"],
              kind === "list" ? "@min-[40rem]/workbench:min-w-52" : "@min-[40rem]/workbench:min-w-70",
              customWidth && "@min-[40rem]/workbench:w-(--side-panel-width)",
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
                "relative flex min-h-0 min-w-0 flex-1 flex-col border-border bg-card @min-[40rem]/workbench:min-w-70 @min-[40rem]/workbench:flex-initial @min-[40rem]/workbench:border-e",
                editorWidth === null ? "@min-[40rem]/workbench:w-panel-editor" : "@min-[40rem]/workbench:w-(--layer-editor-width)",
                !showingLayers && "hidden @min-[64rem]/workbench:flex",
              )}
            >
              {layerEditor}
              <PanelResizeHandle kind="editor" panel={editorPanel} mapPanel={mapPanel} rtl={dir === "rtl"} onChange={next => resize("editor", next)} />
            </div>
          )}
        </div>
        <div ref={mapPanel} className={cn(
          "flex min-h-0 min-w-0 flex-1 overflow-hidden @max-[40rem]/workbench:order-first",
          panelsVisible && !toolPanel && "@min-[40rem]/workbench:min-w-map-canvas",
          toolPanel && "@min-[40rem]/workbench:min-w-80",
        )}>{map}</div>
        {toolPanel && (
          <div
            ref={rightPanel}
            style={toolWidth === null ? undefined : { "--tool-width": toolWidth + "px" } as React.CSSProperties}
            className={cn(
              "relative h-tool-panel min-h-0 shrink-0 border-t border-border @min-[40rem]/workbench:h-full @min-[40rem]/workbench:min-w-80 @min-[40rem]/workbench:shrink @min-[40rem]/workbench:border-t-0 @min-[40rem]/workbench:border-s",
              toolWidth === null
                ? toolKind === "ai"
                  ? "@min-[40rem]/workbench:w-88 @min-[64rem]/workbench:w-108 @min-[80rem]/workbench:w-panel-ai"
                  : "@min-[40rem]/workbench:w-80 @min-[80rem]/workbench:w-88"
                : "@min-[40rem]/workbench:w-(--tool-width)",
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
  return (
    <WorkbenchStorageContext value={storage}>
      <WorkbenchBuffers key={storage?.scope}>{content}</WorkbenchBuffers>
      {storage && loading && (
        <div className="absolute top-16 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-card p-3 shadow-map-float">
          <StorageIndicator storage={storage} />
        </div>
      )}
    </WorkbenchStorageContext>
  )
}
export default AppLayout
