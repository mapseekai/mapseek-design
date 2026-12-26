import { IconPhoto } from "@tabler/icons-react"
import { InputString } from "../ui/blocks/form-inputs/index"
import { Button } from "../ui/components/button"
import SpriteSourceSelect from "./SpriteSourceSelect"
import { Input } from "../ui/components/input"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "../ui/components/popover"
import { type CSSProperties, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { sortedSpriteNames } from "../lib/sprite-names"
import { useEditorUiApi, useEditorUiStore } from "../lib/store/editor-ui-store"
import SpriteThumbnail, { SpriteTileContent } from "./SpriteThumbnail"

export default function InputSprite({
  value,
  names,
  onChange,
  "aria-label": label,
}: {
  value?: string
  names: string[]
  onChange(value: string | undefined): void
  "aria-label"?: string
}) {
  const { t } = useTranslation()
  const searchInput = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const uiStore = useEditorUiApi()
  const preview = useEditorUiStore((state) => value ? state.spritePreviews[value] : undefined)
  const [sourceId, setSourceId] = useState<string | null>(null)
  const sources = useEditorUiStore((state) => state.spriteSources)
  const selected = sources.find(source => source.id === sourceId)
  const query = search.trim().toLowerCase()
  const sorted = useMemo(
    () => open ? sortedSpriteNames(selected?.icons ?? names) : [],
    [open, selected, names],
  )
  const filtered = query ? sorted.filter(name => name.toLowerCase().includes(query)) : sorted
  return (
    <div className="flex min-w-0 items-center gap-2">
      {preview && <SpriteThumbnail compact preview={preview} />}
      <div className="min-w-0 flex-1">
        <InputString aria-label={label} value={value} onChange={onChange} />
      </div>
      <Popover open={open} onOpenChange={(next) => {
        if (next) {
          setSourceId(null)
          setSearch("")
        }
        setOpen(next)
      }}>
        <PopoverTrigger
          render={<Button variant="outline" size="icon-sm" aria-label={t("Choose sprite icon")} />}
        >
          <IconPhoto size={16} />
        </PopoverTrigger>
        <PopoverContent initialFocus={searchInput} align="end" className="max-w-screen-gutter w-80">
          <PopoverTitle>{t("Choose sprite icon")}</PopoverTitle>
          <Input
            ref={searchInput}
            controlSize="sm"
            aria-label={t("Search icons")}
            placeholder={t("Search icons")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <SpriteSourceSelect sources={sources} selected={selected?.id ?? null} onSelect={setSourceId} />
          {open && filtered.length > 0 && (
            <SpriteGrid
              key={JSON.stringify([selected?.id, query])}
              icons={filtered}
              source={selected?.id}
              value={value}
              onSelect={name => {
                onChange(name)
                setOpen(false)
              }}
            />
          )}
          {open && !filtered.length && (
            <p className="text-body-sm text-muted-foreground">
              {t(!sources.length && !names.length ? "Add a sprite source to choose icons." :
                !sorted.length ? "No icons available." : "No matching icons.")}
            </p>
          )}
          {!names.length && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setOpen(false)
                uiStore.getState().setActiveSideView("icons")
              }}
            >
              {t("Manage icons")}
            </Button>
          )}
        </PopoverContent>
      </Popover>
    </div>
  )
}

const columns = 3
const rowHeight = 96
const rowGap = 8
const overscan = 2

function SpriteGrid({ icons, source, value, onSelect }: {
  icons: string[]
  source?: string
  value?: string
  onSelect(name: string): void
}) {
  const previews = useEditorUiStore(state => state.spritePreviews)
  const [first, setFirst] = useState(0)
  const [focused, setFocused] = useState<number | null>(null)
  const count = Math.ceil(icons.length / columns)
  const start = Math.max(0, Math.min(first, count - 1) - overscan)
  // The 288px viewport can show three full rows or parts of four.
  const end = Math.min(count, first + 4 + overscan)
  const rows = Array.from({ length: end - start }, (_, offset) => start + offset)
  // Keep keyboard focus attached even when scrolling with the mouse.
  if (focused !== null && focused < count && !rows.includes(focused)) {
    if (focused < start) rows.unshift(focused)
    else rows.push(focused)
  }

  return (
    <div
      className="scrollbar-gutter-stable -me-1.5 max-h-72 overflow-x-hidden overflow-y-auto overscroll-y-contain pe-1.5"
      onScroll={event => setFirst(Math.max(0, Math.floor(event.currentTarget.scrollTop / rowHeight)))}
    >
      <div className="relative h-(--grid-height)" style={{
        "--grid-height": count * rowHeight - rowGap + "px",
        "--tile-height": rowHeight - rowGap + "px",
      } as CSSProperties}>
        {rows.map(row => (
          <div key={row} className="absolute inset-x-0 top-(--row-top) grid grid-cols-3 gap-2"
            style={{ "--row-top": row * rowHeight + "px" } as CSSProperties}
            onFocus={() => setFocused(row)}
            onBlur={() => setFocused(null)}>
            {icons.slice(row * columns, (row + 1) * columns).map(name => (
              <Button
                key={name}
                variant="card"
                selected={value === name}
                aria-label={name}
                aria-pressed={value === name}
                title={name}
                size="tile"
                className="relative h-(--tile-height) min-w-0"
                onClick={() => onSelect(name)}
              >
                <SpriteTileContent name={name} source={source} preview={previews[name]} selected={value === name} />
              </Button>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
