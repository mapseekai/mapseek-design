import { useState, type ComponentProps } from "react"
import { IconFilter } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { FilterModeSwitch, useFilterSummary } from "../FilterControls"
import { Button } from "../../ui/components/button"
import { LayerDataPopover } from "./LayerDataPopover"
import InputJson from "../InputJson"
import LayerEditorFilter from "./LayerEditorFilter"

export function FilterPopover(props: ComponentProps<typeof LayerEditorFilter>) {
  const { t } = useTranslation()
  const [json, setJson] = useState(false)
  const { layer, onChangeProperty, errors } = props
  const filter = "filter" in layer ? layer.filter : undefined
  const summary = useFilterSummary(filter)
  return (
    <LayerDataPopover
      icon={IconFilter}
      label={t("Filter")}
      title={t("Filter settings")}
      summary={summary}
      actions={
        <FilterModeSwitch json={json || typeof filter === "boolean"} visualDisabled={typeof filter === "boolean"} onChange={setJson} />
      }
      footer={filter !== undefined && (
          <div className="flex justify-end border-t border-border px-3 py-1">
            <Button variant="ghost" size="sm" onClick={() => onChangeProperty(null, "filter", undefined)}>
              {t("Clear filters")}
            </Button>
          </div>
        )}
    >
      {json || typeof filter === "boolean" ? (
        <div className="p-3">
          <InputJson
            value={filter ?? ["all"]}
            lintType="expression"
            propertyKey="filter"
            spec={{ type: "filter" }}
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
