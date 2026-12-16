import { useTranslation } from "react-i18next"
import { combiningFilterOps } from "../lib/filterops"

export function useFilterSummary(filter: unknown) {
  const { t } = useTranslation()
  const root = Array.isArray(filter) && filter[0] === "!" && Array.isArray(filter[1]) && filter[1][0] === "any"
    ? filter[1] : filter
  const group = Array.isArray(root) && combiningFilterOps.includes(root[0])
  const count = group && Array.isArray(root) ? root.length - 1 : Number(Array.isArray(root))
  const excludesAll = filter === false || (Array.isArray(filter) && filter[0] === "any" && count === 0)
  return count
    ? t("{{count}} conditions", { count })
    : excludesAll ? t("No features") : t("All features")
}

export function FilterModeSwitch({ json, onChange, visualDisabled, jsonDisabled }: {
  json: boolean
  onChange(json: boolean): void
  jsonDisabled?: boolean
  visualDisabled: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="flex bg-muted p-0.5">
      {[false, true].map((raw) => (
        <button
          key={String(raw)}
          type="button"
          aria-pressed={json === raw}
          disabled={raw ? jsonDisabled : visualDisabled}
          onClick={() => onChange(raw)}
          className="h-6 cursor-pointer border border-transparent px-2 text-body-sm text-muted-foreground disabled:opacity-50 hover:text-foreground aria-pressed:border-primary/35 aria-pressed:bg-selection-bg aria-pressed:text-primary"
        >
          {raw ? "JSON" : t("Visual")}
        </button>
      ))}
    </div>
  )
}
