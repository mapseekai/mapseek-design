import { useTranslation } from "react-i18next"
import { describeFilter, filterGroup, operators } from "../lib/filter-display"
import { comparisonRows, restoreComparisons } from "../lib/filter-rows"
import { Switch } from "../ui/components/switch"
import { ExpressionForm } from "./ExpressionForm"
import SingleFilterEditor from "./SingleFilterEditor"
import InputSelect from "./InputSelect"
import { InputNumber } from "../ui/blocks/form-inputs"

function field(value: unknown) {
  return Array.isArray(value) && value.length === 2 && value[0] === "get" && typeof value[1] === "string"
    ? value[1] as string : undefined
}

export default function FilterEditor({ rule, update, legacy, branch }: { rule: unknown; update(value: unknown): void; legacy: boolean; branch?: boolean }) {
  const { t } = useTranslation()
  const [op, left, right] = Array.isArray(rule) ? rule : []
  if (typeof rule === "boolean") return (
    <div className="flex items-center justify-between gap-2 pe-2">
      {branch ? t(rule ? "Keep feature" : "Exclude feature") : describeFilter(rule, t)}
      <Switch aria-label={t(branch ? "Keep feature" : "All features")} checked={rule} onCheckedChange={update} />
    </div>
  )
  if (Array.isArray(left) && left[0] === "zoom" && operators.has(op) && typeof right === "number" && Array.isArray(rule) && rule.length === 3)
    return (
      <div className="grid grid-cols-filter-single items-center gap-1.5">
        <span className="text-body-sm">{t("Zoom level")}</span>
        <InputSelect aria-label={t("Comparison")} value={op} options={Array.from(operators)}
          onChange={next => update([next, left, right])} />
        <InputNumber aria-label={t("Zoom level")} value={right} onChange={next => {
          if (next !== undefined) update([op, left, next])
        }} />
      </div>
    )
  const grouped = filterGroup(rule)
  const row = Array.isArray(rule) && !grouped && (legacy && typeof left === "string" ? rule : comparisonRows(rule, true)?.[1])
  if (Array.isArray(row)) return (
    <SingleFilterEditor inline filter={row}
      onChange={next => update(legacy ? next : restoreComparisons(["all", next])[1])} />
  )
  const fallback = Array.isArray(left) && left[0] === "coalesce" && left.length === 3
    && !Array.isArray(left[2]) && typeof left[2] !== "object"
  const name = fallback && field(left[1])
  if (name && operators.has(op) && Array.isArray(rule) && rule.length === 3 &&
      (typeof right === "string" || typeof right === "number" || typeof right === "boolean")) {
    return (
      <div className="flex flex-col gap-1">
        <SingleFilterEditor inline comparisonsOnly filter={[op, name, right]}
          onChange={([operator, key, value]) => update([operator, ["coalesce", ["get", key], left[2]], value])} />
        <span className="text-body-sm text-muted-foreground wrap-anywhere">
          {t("Default value")} {JSON.stringify(left[2])}
        </span>
      </div>
    )
  }
  if (Array.isArray(left) && left[0] === "geometry-type" && operators.has(op) && typeof right === "string" && Array.isArray(rule) && rule.length === 3)
    return <ExpressionForm label={t("Geometry type")} value={rule} onChange={update} />
  const summary = describeFilter(rule, t)
  return <span className="text-body-sm whitespace-pre-line wrap-anywhere">{summary}</span>
}
