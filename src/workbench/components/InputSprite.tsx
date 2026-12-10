import { IconPhoto } from "@tabler/icons-react"
import { InputString } from "../ui/blocks/form-inputs/index"
import { Button } from "../ui/components/button"
import { Input } from "../ui/components/input"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "../ui/components/popover"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { SpritePreview } from "../lib/metadata"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

function Thumbnail({ preview }: { preview?: SpritePreview }) {
  return preview ? (
    <svg
      aria-hidden="true"
      width="32"
      height="32"
      viewBox={`${preview.x} ${preview.y} ${preview.width} ${preview.height}`}
      className="shrink-0 overflow-hidden"
    >
      <image href={preview.image} />
    </svg>
  ) : (
    <IconPhoto aria-hidden="true" size={24} />
  )
}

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
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const previews = useEditorUiStore((state) => state.spritePreviews)
  const filtered = names.filter((name) => name.toLowerCase().includes(search.toLowerCase()))
  return (
    <div className="flex min-w-0 items-center gap-2">
      {value && previews[value] && <Thumbnail preview={previews[value]} />}
      <div className="min-w-0 flex-1">
        <InputString aria-label={label} value={value} onChange={onChange} />
      </div>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={<Button variant="outline" size="icon-sm" aria-label={t("Choose sprite icon")} />}
        >
          <IconPhoto size={16} />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
          <PopoverTitle>{t("Choose sprite icon")}</PopoverTitle>
          <Input
            aria-label={t("Search icons")}
            placeholder={t("Search icons")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto">
            {filtered.map((name) => (
              <Button
                key={name}
                variant="outline"
                aria-label={name}
                aria-pressed={value === name}
                title={name}
                size="tile"
                className="min-w-0"
                onClick={() => {
                  onChange(name)
                  setOpen(false)
                }}
              >
                <Thumbnail preview={previews[name]} />
                <span className="w-full truncate text-body-sm">{name}</span>
              </Button>
            ))}
          </div>
          {!filtered.length && (
            <p className="text-body-sm text-muted-foreground">
              {t(names.length ? "No matching icons." : "Add a sprite source to choose icons.")}
            </p>
          )}
        </PopoverContent>
      </Popover>
    </div>
  )
}
