import { Button } from "../ui/components/button"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import React from "react"
import { useTranslation } from "react-i18next"
import { cn } from "../lib/utils"

type AppLayoutInternalProps = {
  toolbar: React.ReactElement
  iconRail?: React.ReactElement
  layerList: React.ReactElement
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
  listClassName = "",
  layerEditor,
  codeEditor,
  map,
  modals,
  assistant,
}) => {
  const { t, i18n } = useTranslation()
  const { panelsVisible, setPanelsVisible } = useEditorUiStore()
  const [narrowNoticeDismissed, setNarrowNoticeDismissed] = React.useState(false)
  document.body.dir = i18n.dir()
  return (
    <div className="font-sans text-body-md text-foreground">
      {toolbar}
      <div className="fixed inset-x-0 top-12 bottom-0 z-10 flex overflow-hidden bg-background">
        {iconRail}
        <div
          className={cn(
            "absolute inset-y-0 left-16 z-20 flex max-w-[calc(100vw-4rem)] bg-card xl:static xl:max-w-none",
            !panelsVisible && "hidden xl:flex",
          )}
        >
          <div className="flex min-h-0">
            {codeEditor ? (
              <div className="flex w-[min(640px,calc(100vw-4rem))] flex-col border-r border-border">
                {codeEditor}
              </div>
            ) : (
              <>
                <div
                  className={cn(
                    "flex min-h-0 w-[240px] shrink-0 flex-col border-r border-border",
                    layerEditor && "hidden xl:flex xl:w-[208px]",
                    listClassName === "maputnik-layout-list--wide" &&
                      "w-[min(360px,calc(100vw-4rem))]",
                    listClassName === "maputnik-layout-list--extra-wide" &&
                      "w-[min(640px,calc(100vw-4rem))]",
                    listClassName,
                  )}
                >
                  {layerList}
                </div>
                {layerEditor && (
                  <div className="relative flex w-[min(304px,calc(100vw-4rem))] shrink-0 flex-col border-r border-border">
                    {layerEditor}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        {map}
        <div className="absolute right-3 top-3 z-30 xl:hidden">
          <Button
            size="sm"
            variant="outline"
            aria-expanded={panelsVisible}
            onClick={() => setPanelsVisible(!panelsVisible)}
          >
            {t(panelsVisible ? "Show map" : "Show panels")}
          </Button>
        </div>
      </div>
      {!narrowNoticeDismissed && (
        <div
          role="status"
          className="fixed inset-x-3 bottom-3 z-40 flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 font-sans text-body-sm shadow-map-float md:hidden"
        >
          <span className="min-w-0 flex-1">{t("Best edited on a larger screen")}</span>
          <Button size="sm" variant="ghost" onClick={() => setNarrowNoticeDismissed(true)}>
            {t("Dismiss")}
          </Button>
        </div>
      )}
      {assistant}
      {modals}
    </div>
  )
}
export default AppLayout
