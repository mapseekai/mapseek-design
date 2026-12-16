import * as React from "react"
import { IconMap2, IconSearch, IconWorld, type Icon as TablerIcon } from "@tabler/icons-react"
import { cn } from "../../lib/utils"
import { InputGroup, InputGroupAddon, InputGroupInput } from "../../components/input-group"
import { buildCrsList } from "./built-in-crs"
import type { CrsItem, CrsPickerProps } from "./types"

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
}: CrsPickerProps) {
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
      className={cn("w-70 border border-border bg-background text-body-md", className)}
    >
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <IconWorld size={13} strokeWidth={1.75} className="shrink-0 text-muted-foreground" />
        <span className="text-body-md-strong text-foreground">坐标参考系</span>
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
          aria-label="搜索坐标参考系"
          onKeyDown={navigate}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索 EPSG 或名称…"
        />
      </InputGroup>

      {/* Items */}
      <fieldset ref={list} aria-label="坐标参考系" className="max-h-64 min-w-0 overflow-y-auto p-1.5">
        {visibleItems.length === 0 ? (
          <div className="px-3 py-5 text-center text-body-md text-muted-foreground">
            未找到匹配的坐标系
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
                <GroupLabel icon={IconWorld}>球面坐标系</GroupLabel>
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
                  平面坐标系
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
        "mb-1 flex items-center gap-1.5 bg-muted px-2 py-1 text-label-md font-semibold uppercase tracking-code text-muted-foreground",
        className,
      )}
    >
      <Icon size={11} stroke={1.75} className="shrink-0" />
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
  return (
    <button
      type="button"
      onKeyDown={onKeyDown}
      aria-pressed={selected}
      onClick={() => onSelect(item.epsg)}
      className={cn(
        "flex w-full cursor-pointer items-start justify-between text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary px-2 py-1.75",
        "border-l-2",
        selected ? "border-l-primary bg-primary/6" : "border-l-transparent hover:bg-muted",
      )}
    >
      <span className="min-w-0">
        <span
          className={cn(
            "font-mono text-body-md-strong leading-snug",
            selected ? "text-primary" : "text-foreground",
          )}
        >
          {item.epsg}
        </span>
        <span className="mt-0.5 block text-body-sm leading-snug text-muted-foreground">
          {item.description}
        </span>
      </span>
      <span
        className={cn(
          "shrink-0 pl-2 font-mono text-body-md-medium leading-snug",
          selected ? "text-primary" : "text-muted-foreground",
        )}
      >
        {item.name}
      </span>
    </button>
  )
}
