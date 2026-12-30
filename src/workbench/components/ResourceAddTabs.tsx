import { useCallback, useRef, useState, type ReactElement } from "react"
import { useTranslation } from "react-i18next"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/components/tabs"
import type { WorkbenchResourceContext } from "./App"

export type ProjectPicker = {
  render(context: WorkbenchResourceContext): ReactElement | null
  context: WorkbenchResourceContext
}

type Props = {
  project?: ProjectPicker
  onAdded(): void
  children: ReactElement | ((active: boolean) => ReactElement)
  inset?: boolean
}

function useProjectCommit({ project, onAdded }: Props, tab: { value: string }) {
  // A picker result belongs to one visit, even if the user switches back.
  const active = useRef<typeof tab | null>(null)
  const context = project?.context
  const commit = useCallback<WorkbenchResourceContext["commit"]>(next => {
    if (active.current !== tab || !context?.commit(next)) return false
    onAdded()
    return true
  }, [context, onAdded, tab])

  const panelRef = useCallback((panel: HTMLDivElement | null) => {
    active.current = panel && tab.value === "project" ? tab : null
  }, [tab])
  return { commit, panelRef }
}

export default function ResourceAddTabs(props: Props) {
  const { project, children, inset } = props
  const { t } = useTranslation()
  const [tab, setTab] = useState({ value: "project" })
  const context = project?.context
  const { commit, panelRef } = useProjectCommit(props, tab)
  const content = context && project.render({
    get style() { return context.style },
    revision: context.revision,
    canEdit: context.canEdit,
    fitBounds: context.fitBounds,
    setFontLabels: context.setFontLabels,
    commit,
  })

  const manual = typeof children === "function" ? children(!content || tab.value === "manual") : children
  if (!content) return manual

  return (
    <Tabs value={tab.value} onValueChange={value => setTab({ value })} variant="flush">
      <div className={inset ? "px-4 pt-4" : "pb-4"}>
        <TabsList className="w-full">
          <TabsTrigger value="project">{t("From project")}</TabsTrigger>
          <TabsTrigger value="manual">{t("Add manually")}</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="project">
        <div ref={panelRef} className={inset ? "p-4" : undefined}>{content}</div>
      </TabsContent>
      <TabsContent value="manual" keepMounted>
        {manual}
      </TabsContent>
    </Tabs>
  )
}
