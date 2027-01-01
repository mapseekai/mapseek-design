import { useState, type ComponentProps } from "react"
import { IconFilter } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { FilterViewTabs, useFilterSummary } from "../FilterControls"
import { Button } from "../../ui/components/button"
import { LayerDataPopover } from "./LayerDataPopover"
import InputJson from "../InputJson"
import { lazyPanel } from "../lazy-panel"

const LayerEditorFilter = lazyPanel(
  () => import("./LayerEditorFilter"), "Loading panel…", "Could not open panel.",
)

export function FilterPopover(props: ComponentProps<typeof LayerEditorFilter>) {
  const { t } = useTranslation()
  const [json, setJson] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const { layer, onChangeProperty, errors } = props
  const filter = "filter" in layer ? layer.filter : undefined
  const view = json ? "json" : "visual"
  const summary = useFilterSummary(filter)
  return (
    <LayerDataPopover
      icon={IconFilter}
      onOpen={json ? undefined : LayerEditorFilter.preload}
      label={t("Filter")}
      title={t("Filter settings")}
      summary={summary}
      tabs={{
        value: view,
        onValueChange: (next) => setJson(next === "json"),
        list: <FilterViewTabs invalid={invalid} />,
      }}
      footer={json && (filter !== undefined || invalid) && (
          <div className="flex justify-end border-t border-border px-3 py-1">
            <Button variant="ghost" size="sm" onClick={() => { setJson(false); setInvalid(false); onChangeProperty(null, "filter", undefined) }}>
              {t("Clear filters")}
            </Button>
          </div>
        )}
    >
      {view === "json" ? (
        <div className="p-3">
          <InputJson
            value={filter ?? ["all"]}
            lintType="expression"
            propertyKey="filter"
            spec={{ type: "filter" }}
            onInvalidChange={setInvalid}
            onChange={(next) => onChangeProperty(null, "filter", next)}
          />
        </div>
      ) : (
        <LayerEditorFilter key={filter === undefined ? "empty" : "configured"} {...props} />
      )}
      {errors.filter && <p role="alert" className="px-3 pb-2 text-destructive">{errors.filter.message}</p>}
    </LayerDataPopover>
  )
}
