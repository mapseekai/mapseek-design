import { Button } from "../../components/button"
import * as React from "react"
import { useTranslation } from "react-i18next"
import { IconMap2, IconSearch, IconWorld, type Icon as TablerIcon } from "@tabler/icons-react"
import { cn } from "../../lib/utils"
import { InputGroup, InputGroupAddon, InputGroupInput } from "../../components/input-group"
import { resolveLabels } from "../../lib/mapseek-labels"
import { buildCrsList } from "./built-in-crs"
import type { CrsItem, CrsPickerLabels, CrsPickerProps } from "./types"

const DEFAULT_CRS_PICKER_LABELS: CrsPickerLabels = {
  title: "Coordinate Reference System",
  searchLabel: "Search coordinate reference system",
  searchPlaceholder: "Search EPSG or name…",
  listLabel: "Coordinate Reference System",
  noResults: "No matching coordinate systems found",
  geographic: "Geographic CRS",
  projected: "Projected CRS",
}

// ── search filter ─────────────────────────────────────────────────────────────

function filterItems(items: CrsItem[], query: string): CrsItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return items
  return items.filter((i) => i.epsg.toLowerCase().includes(q) || i.name.toLowerCase().includes(q))
}

// ── CrsPicker ─────────────────────────────────────────────────────────────────

export function CrsPicker({
  value: valueProp,
  defaultValue,
  onChange,
  allowedEpsgs,
  extraItems,
  className,
  labels: labelsProp,
}: CrsPickerProps) {
  const { t } = useTranslation()
  const defaultLabels = React.useMemo<CrsPickerLabels>(() => ({
    title: t(DEFAULT_CRS_PICKER_LABELS.title),
    searchLabel: t(DEFAULT_CRS_PICKER_LABELS.searchLabel),
    searchPlaceholder: t(DEFAULT_CRS_PICKER_LABELS.searchPlaceholder),
    listLabel: t(DEFAULT_CRS_PICKER_LABELS.listLabel),
    noResults: t(DEFAULT_CRS_PICKER_LABELS.noResults),
    geographic: t(DEFAULT_CRS_PICKER_LABELS.geographic),
    projected: t(DEFAULT_CRS_PICKER_LABELS.projected),
  }), [t])
  const labels = resolveLabels(defaultLabels, labelsProp)
  const [uncontrolledValue, setUncontrolledValue] = React.useState<string | null>(
    defaultValue ?? null,
  )
  const isControlled = valueProp !== undefined
  const selectedEpsg = isControlled ? (valueProp ?? null) : uncontrolledValue

  const list = React.useRef<HTMLFieldSetElement>(null)
  const search = React.useRef<HTMLInputElement>(null)
  function navigate(event: React.KeyboardEvent) {
    if (event.nativeEvent.isComposing || !list.current) return
    const { key } = event
    if (key !== "ArrowDown" && key !== "ArrowUp" && key !== "Enter") return
    const buttons = Array.from(list.current.querySelectorAll("button"))
    if (!buttons.length) return
    const index = buttons.findIndex(button => button === event.target)
    if (key === "Enter") {
      if (index < 0) {
        event.preventDefault()
        buttons[0].click()
      }
      return
    }
    event.preventDefault()
    if (key === "ArrowDown") buttons[Math.min(buttons.length - 1, index + 1)].focus()
    else if (index === 0) search.current?.focus()
    else buttons[index < 0 ? buttons.length - 1 : index - 1].focus()
  }

  const [query, setQuery] = React.useState("")

  const allItems = React.useMemo(
    () => buildCrsList(allowedEpsgs, extraItems),
    [allowedEpsgs, extraItems],
  )

  const visibleItems = React.useMemo(() => filterItems(allItems, query), [allItems, query])

  const hasQuery = query.trim().length > 0

  function handleSelect(epsg: string) {
    if (!isControlled) setUncontrolledValue(epsg)
    onChange?.(epsg)
  }

  const geographic = visibleItems.filter((i) => i.kind === "geographic")
  const projected = visibleItems.filter((i) => i.kind === "projected")

  return (
    <div
      data-slot="crs-picker"
      className={cn("w-70 max-w-full overflow-hidden rounded-lg border border-border bg-popover text-body-md text-popover-foreground", className)}
    >
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <IconWorld aria-hidden size={13} strokeWidth={1.75} className="shrink-0 text-muted-foreground" />
        <span className="text-body-md-strong text-foreground">{labels.title}</span>
      </div>

      {/* Search */}
      <InputGroup variant="flush">
        <InputGroupAddon>
          <IconSearch
            size={12}
            strokeWidth={2}
            className={cn("shrink-0", hasQuery ? "text-primary" : "text-muted-foreground")}
          />
        </InputGroupAddon>
        <InputGroupInput
          type="text"
          ref={search}
          aria-label={labels.searchLabel}
          onKeyDown={navigate}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={labels.searchPlaceholder}
        />
      </InputGroup>

      {/* Items */}
      <fieldset ref={list} aria-label={labels.listLabel} className="max-h-64 min-w-0 overflow-y-auto p-1.5">
        {visibleItems.length === 0 ? (
          <div className="px-3 py-5 text-center text-body-md text-muted-foreground">
            {labels.noResults}
          </div>
        ) : hasQuery ? (
          visibleItems.map((item) => (
            <CrsRow
              key={item.epsg}
              item={item}
              selected={selectedEpsg === item.epsg}
              onSelect={handleSelect} onKeyDown={navigate}
            />
          ))
        ) : (
          <>
            {geographic.length > 0 && (
              <>
                <GroupLabel icon={IconWorld}>{labels.geographic}</GroupLabel>
                {geographic.map((item) => (
                  <CrsRow
                    key={item.epsg}
                    item={item}
                    selected={selectedEpsg === item.epsg}
                    onSelect={handleSelect} onKeyDown={navigate}
                  />
                ))}
              </>
            )}
            {projected.length > 0 && (
              <>
                <GroupLabel icon={IconMap2} className={geographic.length > 0 ? "mt-1" : undefined}>
                  {labels.projected}
                </GroupLabel>
                {projected.map((item) => (
                  <CrsRow
                    key={item.epsg}
                    item={item}
                    selected={selectedEpsg === item.epsg}
                    onSelect={handleSelect} onKeyDown={navigate}
                  />
                ))}
              </>
            )}
          </>
        )}
      </fieldset>
    </div>
  )
}

// ── sub-components ────────────────────────────────────────────────────────────

function GroupLabel({
  children,
  icon: Icon,
  className,
}: {
  children: React.ReactNode
  icon: TablerIcon
  className?: string
}) {
  return (
    <div
      className={cn(
        "mb-1 flex items-center gap-1.5 rounded-sm bg-muted px-2 py-1 text-label-md uppercase text-muted-foreground",
        className,
      )}
    >
      <Icon aria-hidden size={11} stroke={1.75} className="shrink-0" />
      {children}
    </div>
  )
}

function CrsRow({
  item,
  selected,
  onSelect,
  onKeyDown,
}: {
  item: CrsItem
  selected: boolean
  onSelect: (epsg: string) => void
  onKeyDown: React.KeyboardEventHandler<HTMLButtonElement>
}) {
  const { t, i18n } = useTranslation()
  const description = item.description
    ? typeof i18n?.exists === "function" && i18n.exists(item.description)
      ? t(item.description)
      : item.description
    : undefined
  return (
    <Button
      type="button"
      onKeyDown={onKeyDown}
      aria-pressed={selected}
      onClick={() => onSelect(item.epsg)}
      variant="ghost"
      size="item"
      selected={selected}
      motion="none"
      className="group/crs w-full flex-col items-start"
    >
      <span className="font-mono text-body-md-strong leading-snug">{item.epsg}</span>
      <span title={item.name} className="mt-0.5 max-w-full truncate font-mono text-body-sm leading-snug text-muted-foreground group-aria-pressed/crs:text-primary">
        {item.name}
        {description && ` · ${description}`}
      </span>
    </Button>
  )
}
