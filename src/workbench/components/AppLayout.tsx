import { useEditorUiStore } from "../lib/store/editor-ui-store"
import React from "react"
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
}) => {
  const { i18n } = useTranslation()
  const panelsVisible = useEditorUiStore((state) => state.panelsVisible)
  const showingLayers = useEditorUiStore((state) => state.activeSideView === "layers")
  const dir = i18n.dir()
  React.useEffect(() => {
    document.body.dir = dir
  }, [dir])
  return (
    <div lang={i18n.resolvedLanguage || i18n.language} className="mapseek-workbench font-sans text-body-md text-foreground">
      {toolbar}
      <div className="fixed inset-x-0 top-12 bottom-0 z-10 flex flex-col overflow-hidden bg-background sm:flex-row">
        <div className={panelsVisible ? "flex h-3/5 min-h-72 border-t border-border sm:contents" : "hidden"}>
          {iconRail}
          <div
            className={cn(
              "flex min-h-0 min-w-0 flex-1 flex-col border-e border-border bg-card sm:flex-none",
              listWidth === "default" && "sm:w-60",
              listWidth === "wide" && "sm:w-panel-wide",
              (codeEditor || listWidth === "extra-wide") && "sm:w-panel-code sm:max-w-1/2",
              layerEditor && showingLayers && !codeEditor && "hidden lg:flex lg:w-52 xl:w-56",
              listClassName,
            )}
          >
            {codeEditor ?? layerList}
          </div>
          {layerEditor && !codeEditor && (
            <div
              className={cn(
                "flex min-h-0 min-w-0 flex-1 flex-col border-border bg-card sm:w-panel-editor sm:flex-none sm:border-e",
                !showingLayers && "hidden lg:flex",
              )}
            >
              {layerEditor}
            </div>
          )}
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden max-sm:order-first">{map}</div>
      </div>
      <div hidden={!panelsVisible}>{assistant}</div>
      {modals}
    </div>
  )
}
export default AppLayout
