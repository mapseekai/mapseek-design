import { IconArrowLeft, IconFileImport, IconLine, IconPolygon } from "@tabler/icons-react"
import { useCallback, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  addStyleLibrary, isPresetColor, isStylePreset, parseStyleLibrary,
  type SavedPreset, type StyleLibrary, type StylePreset,
} from "../lib/style-library"
import { Button } from "../ui/components/button"
import { DialogBody, DialogClose, DialogFooter } from "../ui/components/dialog"
import { Input } from "../ui/components/input"
import { Textarea } from "../ui/components/textarea"
import { ToggleGroup, ToggleGroupItem } from "../ui/components/toggle-group"
import { PresetColor, PresetSwatch, StrokeFields } from "./PresetFields"
import type { SourcesPanelProps } from "./SourcesPanel"

type ImportPicker = NonNullable<SourcesPanelProps["libraryImport"]>
type PresetType = NonNullable<StylePreset["type"]>
export type Usage = Record<PresetType, number>

function useLibraryCommit(context: ImportPicker["context"], onAdded: () => void) {
  const visit = useRef<HTMLDivElement>(null)
  const commit = useCallback((data: StyleLibrary) => {
    // A late plugin result must not land in another visit to the dialog.
    if (!visit.current || !context.canEdit || !parseStyleLibrary(data)) return false
    const next = addStyleLibrary(context.style, data)
    if (next === context.style || !context.commit(next)) return false
    onAdded()
    return true
  }, [context, onAdded])
  return { visit, commit }
}

function ImportLibrary({ picker, onAdded, onBack }: {
  picker: ImportPicker
  onAdded(): void
  onBack(): void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState("")
  const [error, setError] = useState(false)
  const [rejected, setRejected] = useState(false)
  const library = useMemo(() => {
    try { return parseStyleLibrary(JSON.parse(text)) }
    catch { return null }
  }, [text])
  const { context, render } = picker
  const { visit, commit } = useLibraryCommit(context, onAdded)
  const slot = render?.({ canEdit: context.canEdit, commit })
  return (
    <>
      <DialogBody>
        <div className="flex flex-col gap-3" ref={visit}>
          <Button variant="ghost" className="self-start" size="sm" type="button" onClick={onBack}>
            <IconArrowLeft aria-hidden />{t("Back to style")}
          </Button>
          {slot ?? <>
            <Input type="file" accept=".json,application/json" aria-label={t("Style library file")}
              onChange={async event => {
                const file = event.target.files?.[0]
                if (!file) return
                setRejected(false)
                try { setText(await file.text()); setError(false) }
                catch { setText(""); setError(true) }
              }} />
            <Textarea aria-label={t("Style library JSON")} placeholder={t("Or paste the style library JSON here")}
              className="max-h-48" value={text} onChange={e => { setRejected(false); setError(false); setText(e.target.value) }} />
            {library ? (
              <div className="flex flex-col gap-2">
                <strong className="truncate">{library.name} · {library.presets.length}</strong>
                <div className="flex flex-wrap gap-1">
                  {library.presets.slice(0, 12).map(p => <PresetSwatch key={p.name} preset={p} />)}
                </div>
              </div>
            ) : (error || text) && <p role="alert" className="text-destructive">{t("Invalid style library file.")}</p>}
            {rejected && <p role="alert" className="text-destructive">{t("No new styles were imported.")}</p>}
          </>}
        </div>
      </DialogBody>
      {!slot && (
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t("Cancel")}</DialogClose>
          <Button disabled={!library || !context.canEdit} onClick={() => library && setRejected(!commit(library))}>
            {t("Import library")}
          </Button>
        </DialogFooter>
      )}
    </>
  )
}

export default function StylePresetForm({ defaultType, initial, presets, usage, save, picker, active, onAdded }: {
  defaultType: PresetType
  initial?: SavedPreset
  presets: SavedPreset[]
  usage?: Usage
  save(value: SavedPreset): void
  picker?: ImportPicker
  active: boolean
  onAdded(): void
}) {
  const { t } = useTranslation()
  const [importing, setImporting] = useState(false)
  const [type, setType] = useState<PresetType>(initial ? initial.type ?? (usage?.line && !usage.fill ? "line" : "fill") : defaultType)
  const [name, setName] = useState(initial?.name ?? "")
  const [fillColor, setFillColor] = useState(initial?.fillColor ?? "#B1DDF4")
  const [stroke, setStroke] = useState({
    strokeColor: initial?.strokeColor ?? "#3881AA", strokeWidth: initial?.strokeWidth ?? 1.5,
  })
  if (importing && picker && active) {
    return <ImportLibrary picker={picker} onAdded={onAdded} onBack={() => setImporting(false)} />
  }
  const line = type === "line"
  const draft: StylePreset = line ? { name: name.trim(), type, ...stroke } : { name: name.trim(), type, fillColor, ...stroke }
  const conflict = presets.some(p => p.id !== initial?.id && p.name === draft.name)
  const valid = isStylePreset(draft) && !conflict
  const updated = usage?.[type] ?? 0
  const unlinked = usage?.[line ? "fill" : "line"] ?? 0
  return (
    <form onSubmit={event => {
      event.preventDefault()
      if (valid && active) save({
        ...draft, id: initial?.id ?? crypto.randomUUID(), ...(initial?.library && { library: initial.library }),
      })
    }}>
      <DialogBody>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ToggleGroup aria-label={t("Style type")} value={[type]} spacing={0} onValueChange={([next]) => {
              if (next === "fill" || next === "line") setType(next)
            }}>
              <ToggleGroupItem type="button" value="fill"><IconPolygon aria-hidden />{t("Area style")}</ToggleGroupItem>
              <ToggleGroupItem type="button" value="line"><IconLine aria-hidden />{t("Line style")}</ToggleGroupItem>
            </ToggleGroup>
            {!initial && picker && (
              <Button type="button" variant="outline" size="sm" onClick={() => setImporting(true)}>
                <IconFileImport aria-hidden />{t("Import library")}
              </Button>
            )}
          </div>
          <label className="flex flex-col gap-1.5 text-body-sm-medium">
            {t("Style name")}
            <Input placeholder={line ? t("e.g. Main road") : t("e.g. Park boundary")} autoComplete="off" value={name}
              aria-invalid={conflict} onChange={event => setName(event.target.value)} />
          </label>
          {conflict && <p role="alert" className="text-body-sm text-destructive">{t("This style name is already in use.")}</p>}
          <div className="rounded-md border border-border bg-muted/30 p-3">
            <svg aria-hidden="true" viewBox="0 0 256 72" className="h-18 w-full" strokeLinejoin="round"
              fill={!line && isPresetColor(fillColor) ? fillColor : "none"}
              stroke={isPresetColor(stroke.strokeColor) ? stroke.strokeColor : "none"} strokeWidth={Math.min(stroke.strokeWidth, 14)}>
              {line ? <path d="M21 57 67 36 99 46 151 14 186 28 235 13" strokeLinecap="round" />
                : <path d="M70 27 122 9 177 18 186 47 133 63 80 53Z" />}
            </svg>
          </div>
          <div className={line ? "grid grid-cols-1 gap-3 sm:grid-cols-2" : "grid grid-cols-1 gap-3 sm:grid-cols-3"}>
            {!line && <PresetColor label={t("Fill color")} color={fillColor} onChange={setFillColor} />}
            <StrokeFields line={line} stroke={stroke} onChange={setStroke} />
          </div>
          {updated > 0 && <p className="text-body-sm text-muted-foreground">{t("Saving updates {{total}} linked layers.", { total: updated })}</p>}
          {unlinked > 0 && <p role="alert" className="text-body-sm text-destructive">
            {t("Saving unlinks {{total}} layers of the other type and keeps their appearance.", { total: unlinked })}
          </p>}
        </div>
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" type="button" />}>{t("Cancel")}</DialogClose>
        <Button type="submit" disabled={!valid}>{t("Save")}</Button>
      </DialogFooter>
    </form>
  )
}
