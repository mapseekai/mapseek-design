import { useCallback, useState } from "react"
import { IconChevronDown, IconFilter } from "@tabler/icons-react"
import { createExpression } from "@maplibre/maplibre-gl-style-spec"
import { useTranslation } from "react-i18next"
import { comparisonRows, restoreComparisons } from "../lib/filter-rows"
import { FilterModeSwitch, useFilterSummary } from "./FilterControls"
import FilterEditor from "./FilterEditor"
import InputJson from "./InputJson"
import { FilterFieldOptions } from "./SingleFilterEditor"

function validateFilter(next: unknown) {
  const result = createExpression(next, "filter", {
    type: "boolean", "property-type": "data-driven", transition: false,
  })
  return result.result === "error" ? result.value.map(error => error.message) : []
}

export default function SourceFilter({ value, fields, onChange, onInvalid }: {
  value: unknown
  fields: string[][]
  onChange(next: unknown): void
  onInvalid?(invalid: boolean): void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [json, setJson] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const summary = useFilterSummary(value)
  const rows = Array.isArray(value) ? comparisonRows(value, true) : undefined
  const complex = value !== undefined && !rows
  const updateValidity = useCallback((next: boolean) => {
    setInvalid(next)
    onInvalid?.(next)
  }, [onInvalid])
  return (
    <div className="border border-border">
      <div className="flex items-center gap-2 bg-muted/40 px-3">
        <button type="button" className="flex h-10 flex-1 cursor-pointer items-center gap-2 text-body-md"
          aria-expanded={open} onClick={() => setOpen(!open)}>
          <IconFilter size={16} stroke={1.7} className="text-muted-foreground" />
          <span>{t("Feature filter")}</span>
          {!open && <span className="ms-auto text-body-sm text-muted-foreground">{summary}</span>}
          <IconChevronDown size={14} className={open ? "rotate-180" : ""} />
        </button>
        {open && <>
          {(value !== undefined || invalid) && (
            <button type="button" className="px-1 text-body-sm text-primary hover:underline"
              onClick={() => { updateValidity(false); setJson(false); onChange(undefined) }}>
              {t("Clear filters")}
            </button>
          )}
          <FilterModeSwitch json={json || complex} visualDisabled={complex || invalid} onChange={setJson} />
        </>}
      </div>
      <div hidden={!open} className="border-t border-border px-3 pb-3">
        {open || invalid ? json || complex ? (
          <>
            {complex && <p className="pt-2 text-body-sm text-muted-foreground">{t("This expression can only be edited as JSON.")}</p>}
            <div className="mt-3 h-48">
              <InputJson hideTitle withScroll lintType="expression" propertyKey="filter" value={value ?? ["all"]}
                validateValue={validateFilter} onInvalidChange={updateValidity} onChange={onChange} />
            </div>
          </>
        ) : (
          <FilterFieldOptions.Provider value={fields}>
            <FilterEditor rowsOnly filter={rows} onChange={next => onChange(restoreComparisons(next))} />
          </FilterFieldOptions.Provider>
        ) : null}
      </div>
    </div>
  )
}
