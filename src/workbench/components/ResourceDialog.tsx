import { IconPlus, IconIcons, IconTypography } from "@tabler/icons-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { validateUrl, UrlValidationError } from "../lib/url"
import { Button } from "../ui/components/button"
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter, DialogTrigger } from "../ui/components/dialog"
import { Input } from "../ui/components/input"
import { Tag } from "../ui/components/tag"
import ResourceAddTabs, { type ProjectPicker } from "./ResourceAddTabs"
import InputUrl from "./InputUrl"
import { StyleEditorPanelCard } from "../ui/blocks/style-editor-panel/index"

type ResourceDialogProps = {
  kind: "font" | "sprite"
  initial?: { id: string; url: string }
  existingIds?: string[]
  project?: ProjectPicker
  currentGlyphs?: string
  onSave(url: string, id: string): void
  onRemove?(): void
}

export default function ResourceDialog({
  kind, initial, project, existingIds, currentGlyphs, onSave, onRemove,
}: ResourceDialogProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [address, setAddress] = useState("")
  const [identifier, setIdentifier] = useState("")
  const font = kind === "font"
  const title = initial
    ? (font ? t("Edit font service") : t("Edit sprite"))
    : (font ? t("Add font") : t("Add icons"))
  const label = font ? t("Glyphs URL") : t("Sprite URL")
  const replacing = font && !initial && !!currentGlyphs
  const id = identifier.trim()
  const url = address.trim()
  const duplicate = !font && id !== initial?.id && existingIds?.includes(id)
  const valid = url && validateUrl(url) === UrlValidationError.None && (font
    ? url.includes("{fontstack}") && url.includes("{range}") && url !== currentGlyphs
    : id && !duplicate && !/\.(png|json)($|[?#])/i.test(url))

  function changeOpen(next: boolean) {
    if (next) {
      setAddress(initial?.url ?? "")
      let nextId = "default"
      for (let i = 1; existingIds?.includes(nextId); i++) nextId = `sprite${i}`
      setIdentifier(initial?.id ?? nextId)
    }
    setOpen(next)
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      {initial ? (
        <StyleEditorPanelCard
          title={font ? t("Font service") : initial.id === "default" ? t("Sprite sheet") : initial.id}
          subtitle={initial.url}
          icon={font ? <IconTypography size={20} stroke={1.7} /> : <IconIcons size={19} stroke={1.7} />}
          meta={font ? <Tag color="blue" size="sm">PBF</Tag> : undefined}
          onOpenDialog={() => changeOpen(true)}
        />
      ) : (
        <DialogTrigger render={<Button type="button" size="sm" />}>
          <IconPlus data-icon="inline-start" aria-hidden="true" />
          {title}
        </DialogTrigger>
      )}
      <DialogContent title={title} width={440}>
        <ResourceAddTabs project={open && !initial ? project : undefined} onAdded={() => setOpen(false)} inset>
          <form onSubmit={(event) => {
            event.preventDefault()
            if (!valid) return
            onSave(url, id)
            setOpen(false)
          }}>
            <DialogBody>
              <div className="flex flex-col gap-3">
                {replacing && <p>{t("This style supports one font service. Adding a new URL will replace the current one.")}</p>}
                {!font && (
                  <label className="flex flex-col gap-1">
                    {t("Sprite ID")}
                    <Input value={identifier} onChange={(event) => setIdentifier(event.target.value)} aria-invalid={duplicate} />
                    {duplicate && <span className="text-destructive">{t("Sprite ID already exists")}</span>}
                  </label>
                )}
                <div className="flex flex-col gap-1">
                  <span>{label}</span>
                  <InputUrl aria-label={label} value={address} onInput={setAddress} onChange={(value) => setAddress(value ?? "")} />
                  <p className="text-body-sm text-muted-foreground">
                    {font ? t("Use a glyph URL template with {fontstack} and {range}.") : t("Enter the sprite URL without .json or .png.")}
                  </p>
                </div>
              </div>
            </DialogBody>
            <DialogFooter>
              {onRemove && (
                <Button
                  type="button"
                  variant="destructive-ghost"
                  className="sm:me-auto"
                  onClick={() => {
                    setOpen(false)
                    onRemove()
                  }}
                >
                  {font ? t("Remove font service") : t("Remove sprite")}
                </Button>
              )}
              <DialogClose render={<Button type="button" variant="outline" />}>{t("Cancel")}</DialogClose>
              <Button type="submit" disabled={!valid}>{initial ? t("Save") : replacing ? t("Replace") : t("Add")}</Button>
            </DialogFooter>
          </form>
        </ResourceAddTabs>
      </DialogContent>
    </Dialog>
  )
}
