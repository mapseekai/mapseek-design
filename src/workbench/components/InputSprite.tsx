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
import { useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import SpriteThumbnail from "./SpriteThumbnail"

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
  const previews = useEditorUiStore((state) => state.spritePreviews)
  const [sourceId, setSourceId] = useState<string | null>(null)
  const sources = useEditorUiStore((state) => state.spriteSources)
  const selected = sources.find(source => source.id === sourceId)
  const icons = selected?.icons ?? names
  const query = search.trim().toLowerCase()
  const filtered = useMemo(() => query ? icons.filter(name => name.toLowerCase().includes(query)) : icons, [icons, query])
  return (
    <div className="flex min-w-0 items-center gap-2">
      {value && previews[value] && <SpriteThumbnail compact preview={previews[value]} />}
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
          <div className="grid empty:hidden max-h-72 grid-cols-3 gap-2 overflow-y-auto">
            {filtered.map((name) => (
              <Button
                key={name}
                variant="outline"
                aria-label={name}
                aria-pressed={value === name}
                title={name}
                size="tile"
                className="min-h-16 min-w-0"
                onClick={() => {
                  onChange(name)
                  setOpen(false)
                }}
              >
                <SpriteThumbnail preview={previews[name]} />
                <span className="w-full truncate text-body-sm">{selected && selected.id !== "default" ? name.slice(selected.id.length + 1) : name}</span>
              </Button>
            ))}
          </div>
          {!filtered.length && (
            <p className="text-body-sm text-muted-foreground">
              {t(!sources.length && !names.length ? "Add a sprite source to choose icons." :
                !icons.length ? "No icons available." : "No matching icons.")}
            </p>
          )}
          {!names.length && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setOpen(false)
                useEditorUiStore.getState().setActiveSideView("icons")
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
