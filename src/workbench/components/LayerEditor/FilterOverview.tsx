import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { IconChevronDown } from "@tabler/icons-react"
import { InputNumber, InputString } from "../../ui/blocks/form-inputs/index"
import { Switch } from "../../ui/components/switch"

const operators = new Map([
  ["==", "="], ["!=", "≠"], [">=", "≥"], ["<=", "≤"], ["<", "<"], [">", ">"],
])
const groups = new Map([["all", "Match all"], ["any", "Match any"], ["none", "Match none"]])

function field(value: unknown) {
  return Array.isArray(value) && value.length === 2 && value[0] === "get" && typeof value[1] === "string"
    ? value[1] as string : undefined
}

// Present the expression as written. A quick edit replaces only its literal operand.
function Condition({ rule, update }: { rule: unknown; update(value: unknown): void }) {
  const { t } = useTranslation()
  const [op, left, right] = Array.isArray(rule) ? rule : []
  const fallback = Array.isArray(left) && left[0] === "coalesce" && left.length === 3
    && !Array.isArray(left[2]) && typeof left[2] !== "object"
  const name = field(fallback ? left[1] : left) ??
    (Array.isArray(left) && left[0] === "geometry-type" ? t("Geometry type") : undefined)
  const symbol = operators.get(op)
  if (symbol && name && Array.isArray(rule) && rule.length === 3 &&
      (typeof right === "string" || typeof right === "number" || typeof right === "boolean")) {
    const change = (value: unknown) => update([op, left, value])
    const label = name + " " + symbol
    return (
      <div className="grid grid-cols-filter-comparison items-center gap-2 p-2.5">
        <div className="min-w-0">
          <div className="font-medium wrap-anywhere">{name}</div>
          {fallback && <div className="text-xs text-muted-foreground wrap-anywhere">
            {t("Default value")} {JSON.stringify(left[2])}
          </div>}
        </div>
        <span className="rounded-md bg-selection-bg text-center font-semibold text-primary">{symbol}</span>
        {typeof right === "number" ? (
          <InputNumber aria-label={label} value={right} onChange={v => { if (v !== undefined) change(v) }} />
        ) : typeof right === "boolean" ? (
          <span className="flex items-center gap-2">
            <Switch aria-label={label} checked={right} onCheckedChange={change} />
            {t(right ? "true" : "false")}
          </span>
        ) : (
          <InputString aria-label={label} value={right} onChange={v => change(v ?? "")} />
        )}
      </div>
    )
  }
  const groupLabel = groups.get(op)
  if (Array.isArray(rule) && groupLabel && rule.length > 1) {
    return (
      <div className="p-2.5">
        <div className="mb-2 flex items-center gap-2 font-semibold">
          {t(groupLabel)}
          <span className="text-xs font-normal text-muted-foreground">{rule.length - 1}</span>
        </div>
        <div className="divide-y divide-border rounded-md border border-border bg-background">
          {rule.slice(1).map((child, i) => (
            <Condition key={i} rule={child} update={next => {
              const copy = rule.slice()
              copy[i + 1] = next
              update(copy)
            }} />
          ))}
        </div>
      </div>
    )
  }
  const negated = op === "!" && Array.isArray(left) && Array.isArray(rule) && rule.length === 2
  const expr = negated ? left : rule
  let summary = JSON.stringify(rule)
  if (Array.isArray(expr) && expr[0] === "has" && expr.length === 2) {
    summary = expr[1] + " " + t(negated ? "Field missing" : "Field exists")
  } else if (Array.isArray(expr) && expr[0] === "in" && field(expr[1]) && expr[2]?.[0] === "literal") {
    summary = field(expr[1]) + (negated ? " ∉ " : " ∈ ") + JSON.stringify(expr[2][1])
  }
  return <div className="p-2.5 text-body-sm wrap-anywhere">{summary}</div>
}

export default function FilterOverview({ filter, onChange, children }: {
  filter: unknown[]
  onChange(value: unknown): void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const [advanced, setAdvanced] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      {!advanced && <Condition rule={filter} update={onChange} />}
      <button type="button" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}
        className="flex cursor-pointer items-center justify-center gap-1 rounded-md border border-border py-2 text-body-sm text-primary hover:bg-selection-bg">
        {advanced ? t("Back to conditions") : t("Edit full expression")}
        <IconChevronDown className={advanced ? "rotate-180" : ""} size={14} />
      </button>
      {advanced && children}
    </div>
  )
}
