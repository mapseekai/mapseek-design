import { Fragment, useContext, useState } from "react"
import { IconChevronDown, IconChevronRight, IconPlus } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { describeFilter, zoomRange } from "../lib/filter-display"
import { InputAutocomplete, InputNumber, InputString } from "../ui/blocks/form-inputs"
import { Button } from "../ui/components/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/components/table"
import { FilterFieldOptions } from "./SingleFilterEditor"
import FilterEditor from "./FilterEditor"
import { FilterMenu } from "./FilterEditorBlock"

// A split duplicates the active predicate so adding a stop alone never changes visibility.
function splitPoint(value: unknown[], output: number) {
  const start = output === 2 ? 0 : Number(value[output - 1])
  const end = output === value.length - 1 ? 25 : Number(value[output + 1])
  const next = Math.max(1, Math.floor(start) + 1)
  if (next >= end || next > 24) return
  return output === 2 ? Math.min(24, Math.ceil(end) - 1) : next
}

export function FilterBranchTable({ value, onChange }: { value: unknown[]; onChange(next: unknown[]): void }) {
  const { t } = useTranslation()
  const fields = useContext(FilterFieldOptions)
  const [editing, setEditing] = useState<number>()
  const [error, setError] = useState("")
  const zoom = value[0] === "step"
  const match = value[0] === "match"
  const first = match ? 3 : 2
  const last = value.length - 1
  const outputs: number[] = []
  for (let i = first; i < last; i += 2) outputs.push(i)
  outputs.push(last)
  const field = match && Array.isArray(value[1]) && value[1][0] === "get" && value[1].length === 2
    ? value[1][1] : undefined
  const select = (i?: number) => {
    setEditing(i)
    setError("")
  }
  const update = (i: number, item: unknown) => {
    const next = value.slice()
    next[i] = item
    setError("")
    onChange(next)
  }
  const insert = (output: number) => {
    const threshold = splitPoint(value, output)
    if (threshold === undefined) return
    const next = value.slice()
    next.splice(output + 1, 0, threshold, value[output])
    select(output + 2)
    onChange(next)
  }
  const addBranch = () => {
    const next = value.slice()
    let key: unknown = ["has", "name"]
    if (match) {
      const labels = value.slice(2, last).filter((_, i) => i % 2 === 0).flat()
      const numeric = typeof labels[0] === "number"
      let index = 1
      while (labels.includes(numeric ? index : String(index))) index++
      key = numeric ? index : String(index)
    }
    next.splice(last, 0, key, value[last])
    select(last + 1)
    onChange(next)
  }
  const editKey = (i: number) => {
    const key = value[i - 1]
    if (zoom) return (
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-body-sm">{t("Start zoom")}</span>
        <InputNumber aria-label={t("Start zoom")} value={Number(key)} onChange={next => {
          if (next === undefined || (i > 4 && next <= Number(value[i - 3])) ||
            (i < last && next >= Number(value[i + 1]))) {
            setError(t("Stop thresholds must increase without duplicates."))
          } else update(i - 1, next)
        }} />
      </div>
    )
    if (!match) return <FilterEditor rule={key} legacy={false} update={next => update(i - 1, next)} />
    const items = Array.isArray(key) ? key : [key]
    return items.map((entry, index) => {
      const change = (next: string | number) => {
        const labels = items.slice()
        labels[index] = next
        const all = value.slice(2, last).filter((_, j) => j % 2 === 0).flat()
        if (next !== entry && all.includes(next)) return setError(t("Duplicate match value"))
        update(i - 1, Array.isArray(key) ? labels : next)
      }
      return typeof entry === "number"
        ? <InputNumber key={index} aria-label={t("Match value")} value={entry} onChange={v => { if (v !== undefined) change(v) }} />
        : <InputString key={index} aria-label={t("Match value")} value={String(entry)} onChange={v => change(v ?? "")} />
    })
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {typeof field === "string" && <InputAutocomplete controlSize="sm" aria-label={t("Match by field")} options={fields}
        value={field} onChange={next => update(1, ["get", next ?? ""])} />}
      {match && field === undefined && <span className="text-body-sm wrap-anywhere">{describeFilter(value[1], t)}</span>}
      <Table size="sm" className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-2/5">{zoom ? t("Zoom interval") : match ? t("Match value") : t("When")}</TableHead>
            <TableHead>{t("Filter condition")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {outputs.map(i => {
            const fallback = zoom ? i === 2 : i === last
            const key = value[i - 1]
            const label = zoom ? zoomRange(value, i) : fallback ? t("Otherwise") :
              match ? (Array.isArray(key) ? key.join(", ") : String(key)) : describeFilter(key, t)
            const summary = typeof value[i] === "boolean" ? t(value[i] ? "Keep feature" : "Exclude feature") : describeFilter(value[i], t)
            const active = editing === i
            return (
              <Fragment key={i}>
                <TableRow data-state={active ? "selected" : undefined}>
                  <TableCell colSpan={2}>
                    <Button type="button" variant="ghost" size="xs" className="h-auto w-full justify-start"
                      aria-label={label + " " + summary} aria-expanded={active} onClick={() => select(active ? undefined : i)}>
                      <span className="w-2/5 shrink-0 text-start whitespace-normal wrap-anywhere">{label}</span>
                      <span className="min-w-0 flex-1 text-start whitespace-normal wrap-anywhere">{summary}</span>
                      {active ? <IconChevronDown data-icon="inline-end" /> : <IconChevronRight data-icon="inline-end" />}
                    </Button>
                  </TableCell>
                </TableRow>
                {active && (
                  <TableRow>
                    <TableCell colSpan={2} className="whitespace-normal">
                      <div className="flex min-w-0 flex-col gap-2">
                        {!fallback && editKey(i)}
                        {error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
                        {!zoom && <span className="text-body-sm text-muted-foreground">{t("Filter condition")}</span>}
                        <FilterEditor branch rule={value[i]} legacy={false} update={next => update(i, next)} />
                        <div className="flex items-center justify-between">
                          {(zoom || !fallback) && <FilterMenu label={t(zoom ? "Branch actions" : "Case actions")} actions={zoom ? [
                            { label: t("Insert before"), disabled: fallback || splitPoint(value, i - 2) === undefined, run: () => insert(i - 2) },
                            { label: t("Insert after"), disabled: splitPoint(value, i) === undefined, run: () => insert(i) },
                          ] : [
                            { label: t("Move up"), disabled: i === first, run: () => {
                              const next = value.slice()
                              next.splice(i - 3, 0, ...next.splice(i - 1, 2))
                              select(i - 2)
                              onChange(next)
                            }},
                            { label: t("Move down"), disabled: i === last - 1, run: () => {
                              const next = value.slice()
                              next.splice(i + 1, 0, ...next.splice(i - 1, 2))
                              select(i + 2)
                              onChange(next)
                            }},
                          ]} remove={fallback ? undefined : {
                            label: t(zoom ? "Remove interval" : "Remove branch"), disabled: outputs.length <= 2,
                            run: () => {
                              const next = value.slice()
                              next.splice(i - 1, 2)
                              select()
                              onChange(next)
                            },
                          }} />}
                          <Button type="button" size="xs" variant="outline" className="ms-auto" onClick={() => select()}>{t("Done")}</Button>
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            )
          })}
        </TableBody>
      </Table>
      <Button type="button" size="sm" variant="ghost" disabled={zoom && splitPoint(value, last) === undefined}
        onClick={() => zoom ? insert(last) : addBranch()}>
        <IconPlus data-icon="inline-start" />{t(zoom ? "Add interval" : "Add branch")}
      </Button>
    </div>
  )
}
