import { useState } from "react"
import { IconChevronDown, IconChevronRight, IconMathFunction } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { convertFilter } from "@maplibre/maplibre-gl-style-spec"
import isEqual from "lodash.isequal"
import latest from "../../style-spec"
import type { MappedLayerErrors } from "../lib/definitions"
import { filterGroup, groupLabels, isZoomStep } from "../lib/filter-display"
import { Button } from "../ui/components/button"
import { Tag } from "../ui/components/tag"
import { cn } from "../ui/lib/utils"
import { StyleFilterEditorActions, StyleFilterEditorInlineError, StyleFilterEditorRow } from "../ui/blocks/style-filter-editor"
import ExpressionProperty from "./_ExpressionProperty"
import { AddFilter, FilterMenu } from "./FilterEditorBlock"
import FilterEditor from "./FilterEditor"
import { FilterBranchTable } from "./FilterBranchTable"
import InputSelect from "./InputSelect"
import InputJson from "./InputJson"
import { validateFilterExpression } from "../lib/filter-rows"

function CustomCondition({ value, commit, cancel, path }: {
  path: string[]
  value: unknown
  commit(next: unknown): void
  cancel(): void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(value)
  const [invalid, setInvalid] = useState(false)
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="h-40">
        <InputJson bufferPath={["filter", ...path]} hideTitle withScroll lintType="expression" propertyKey="filter" value={draft}
          validateValue={validateFilterExpression} onInvalidChange={setInvalid} onChange={setDraft} />
      </div>
      <StyleFilterEditorActions>
        <Button type="button" size="sm" variant="ghost" onClick={cancel}>{t("Cancel")}</Button>
        <Button type="button" size="sm" disabled={invalid} onClick={() => commit(draft)}>{t("Confirm")}</Button>
      </StyleFilterEditorActions>
    </div>
  )
}

type GroupProps = {
  mode: string
  rules: unknown[]
  legacy: boolean
  source: boolean
  depth: number
  path: string[]
  errors?: MappedLayerErrors
  update(value: unknown[]): void
}

function Rule({ rule, index, group }: { rule: unknown; index: number; group: GroupProps }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(true)
  const [custom, setCustom] = useState<unknown>()
  const { rules, legacy, source, depth } = group
  const change = (next: unknown) => group.update(rules.map((item, j) => index === j ? next : item))
  const move = (offset: number) => {
    const next = rules.slice()
    next.splice(index, 1)
    next.splice(index + offset, 0, rule)
    group.update(next)
  }
  const nested = filterGroup(rule)
  const zoom = Array.isArray(rule) && isZoomStep(rule)
  const branch = Array.isArray(rule) && (rule[0] === "match" || rule[0] === "case")
  const menu = (
    <FilterMenu label={t("More actions") + " · " + (index + 1)} actions={[
      ...(!legacy ? [{ label: t("Edit expression"), run: () => setCustom(rule) }] : []),
      { label: t("Duplicate condition"), run: () => group.update([...rules.slice(0, index + 1), rule, ...rules.slice(index + 1)]) },
      ...(!nested ? [{ label: t("Wrap in group"), run: () => change(["all", rule]) }] : []),
      { label: t("Move up"), disabled: index === 0, run: () => move(-1) },
      { label: t("Move down"), disabled: index === rules.length - 1, run: () => move(1) },
    ]} remove={{
      label: t(nested ? "Delete group" : "Delete filter block"),
      run: () => group.update(rules.filter((_, j) => j !== index)),
    }} />
  )
  if (custom !== undefined && custom === rule) return <CustomCondition path={[...group.path, String(index)]} value={rule} cancel={() => setCustom(undefined)}
    commit={next => { setCustom(undefined); change(next) }} />
  if (!Array.isArray(rule) || (!nested && !zoom && !branch)) return (
    <StyleFilterEditorRow action={menu}>
      <FilterEditor rule={rule} update={change} legacy={legacy} />
    </StyleFilterEditorRow>
  )
  const title = nested ? groupLabels.get(nested.mode) ?? nested.mode
    : zoom ? "By zoom level" : rule[0] === "match" ? "Match by field" : "Conditional branches"
  const count = nested ? nested.rules.length : zoom ? (rule.length - 1) / 2 : Math.floor((rule.length - 2) / 2)
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center gap-1">
        <Button type="button" size="sm" variant="ghost" className="min-w-0 flex-1 justify-start"
          aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <IconChevronDown data-icon="inline-start" /> : <IconChevronRight data-icon="inline-start" />}
          <span className="truncate">{t(title)}</span>
          <Tag color="gray" size="sm" numeric>{count}</Tag>
        </Button>
        {menu}
      </div>
      {open && (nested ? (
        <div className={cn("min-w-0", depth < 2 && "ms-2 border-s border-border ps-2")}>
          <Group {...nested} path={[...group.path, String(index)]} legacy={legacy} source={source} depth={depth + 1} update={change} />
        </div>
      ) : <FilterBranchTable value={rule} onChange={change} />)}
    </div>
  )
}

function Group(props: GroupProps) {
  const { mode, rules, legacy, source, errors, update } = props
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const combine = (next: unknown[], op = mode) => update(
    op === "none" && !legacy ? ["!", ["any", ...next]] : [op, ...next],
  )
  const append = (rule: unknown) => combine([...rules, rule])
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-body-sm text-muted-foreground">{t("Match mode")}</span>
        <div className="w-36 max-w-full">
          <InputSelect aria-label={t("Match mode")} value={mode}
            options={Array.from(groupLabels, ([op, label]): [string, string] => [op, t(label)])}
            onChange={next => { if (next !== mode) combine(rules, next) }} />
        </div>
      </div>
      {!rules.length && <p className="py-2 text-center text-body-sm text-muted-foreground">{t(mode === "any" ? "No features" : "All features")}</p>}
      {rules.length > 0 && <div className="min-w-0 divide-y divide-border border-y border-border">
        {rules.map((rule, index) => {
          const error = errors?.[`filter[${index + 1}]`]
          return (
            <div key={index} className="py-2">
              <Rule rule={rule} index={index} group={{...props, update: combine}} />
              {error && <StyleFilterEditorInlineError>{error.message}</StyleFilterEditorInlineError>}
            </div>
          )
        })}
      </div>}
      {adding ? <CustomCondition path={[...props.path, "add"]} value={["has", "name"]} cancel={() => setAdding(false)}
        commit={next => { setAdding(false); append(next) }} /> :
        <AddFilter legacy={legacy} source={source} append={append} custom={() => setAdding(true)} />}
    </div>
  )
}

export default function FilterBuilder({ value, source = false, errors, onChange, onClear }: {
  value: unknown
  source?: boolean
  errors?: MappedLayerErrors
  onChange(next: unknown): void
  onClear?(): void
}) {
  const { t } = useTranslation()
  const [advanced, setAdvanced] = useState(false)
  const filter = value ?? ["all"]
  const group = filterGroup(filter)
  const converted = !source && Array.isArray(filter)
    ? convertFilter(filter as Parameters<typeof convertFilter>[0]) : filter
  const legacy = !source && (!isEqual(converted, filter) || (Array.isArray(filter) && filter[0] === "none"))
  const canExpand = !source && Array.isArray(filter) && filter.length > 1
  const toggle = canExpand && (
    <Button type="button" variant="ghost" size="sm" aria-expanded={advanced} onClick={() => {
      if (!advanced && legacy) onChange(converted)
      setAdvanced(!advanced)
    }}>
      <IconMathFunction data-icon="inline-start" />
      {advanced ? t("Back to conditions") : legacy ? t("Convert to expression") : t("Edit full expression")}
    </Button>
  )
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {advanced && canExpand ? <>
        {toggle}
        <ExpressionProperty fieldName="filter" fieldSpec={{ ...latest.layer.filter, type: "filter" }}
          value={filter} errors={errors} onChange={onChange} />
      </> : <>
        <Group path={[]} mode={group?.mode ?? "all"} rules={group?.rules ?? [filter]}
          legacy={legacy} source={source} depth={0} errors={errors} update={next => {
            onChange(!group && next.length === 2 && next[0] === "all" ? next[1] : next)
          }} />
        {(canExpand || (onClear && value !== undefined)) && (
          <div className="flex flex-wrap items-center justify-between border-t border-border pt-2">
            {toggle}
            {onClear && value !== undefined && <Button type="button" className="ms-auto" size="sm" variant="ghost" onClick={onClear}>{t("Clear filters")}</Button>}
          </div>
        )}
      </>}
    </div>
  )
}
