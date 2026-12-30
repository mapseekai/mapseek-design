import { IconArrowLeft, IconFileImport, IconLine, IconPolygon, IconCircle, IconTypography } from "@tabler/icons-react"
import { useCallback, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  addStyleLibrary, isStylePreset, parseStyleLibrary, portablePreset,
  type SavedPreset, type StyleLibrary,
} from "../lib/style-library"
import { Block } from "../ui/blocks/layout"
import { StyleEditorModalAlert } from "../ui/blocks/style-editor-modal"
import { Alert } from "../ui/components/alert"
import { Item, ItemContent, ItemTitle } from "../ui/components/item"
import { Button } from "../ui/components/button"
import { DialogBody, DialogClose, DialogFooter } from "../ui/components/dialog"
import { Input } from "../ui/components/input"
import { Textarea } from "../ui/components/textarea"
import { ToggleGroup, ToggleGroupItem } from "../ui/components/toggle-group"
import { PresetSwatch, typeLabels } from "./PresetSwatch"
import { defaultDrafts, PresetOptions } from "./PresetOptions"
import { presetTypes, type PresetType } from "../lib/style-preset"
import type { SourcesPanelProps } from "./SourcesPanel"

type ImportPicker = NonNullable<SourcesPanelProps["libraryImport"]>
const icons = { point: IconCircle, line: IconLine, fill: IconPolygon, text: IconTypography }
const examples = { point: "e.g. Tram stop", line: "e.g. Main road", fill: "e.g. Park boundary", text: "e.g. District label" }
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
            <Block wideMode label={t("Style library file")}>
              <Input type="file" accept=".json,application/json"
                onChange={async event => {
                  const file = event.target.files?.[0]
                  if (!file) return
                  setRejected(false)
                  try { setText(await file.text()); setError(false) }
                  catch { setText(""); setError(true) }
                }} />
            </Block>
            <Block wideMode label={t("Style library JSON")} error={(error || text) && !library
              ? { message: t("Invalid style library file.") } : undefined}>
              <Textarea font="mono" density="compact" aria-label={t("Style library JSON")} placeholder={t("Or paste the style library JSON here")}
                className="max-h-48" value={text} onChange={e => { setRejected(false); setError(false); setText(e.target.value) }} />
            </Block>
            {library && (
              <Item variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle>{library.name} · {library.presets.length}</ItemTitle>
                  <div className="flex flex-wrap gap-1">
                    {library.presets.slice(0, 12).map(p => <PresetSwatch key={p.name} preset={p} />)}
                  </div>
                </ItemContent>
              </Item>
            )}
            {rejected && <StyleEditorModalAlert>{t("No new styles were imported.")}</StyleEditorModalAlert>}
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

export default function StylePresetForm({ defaultType, initial, presets, usage, save, picker, active, onAdded, incompatibleGradients = 0 }: {
  defaultType: PresetType
  initial?: SavedPreset
  presets: SavedPreset[]
  usage?: Usage
  save(value: SavedPreset): void
  picker?: ImportPicker
  active: boolean
  incompatibleGradients?: number
  onAdded(): void
}) {
  const { t } = useTranslation()
  const [importing, setImporting] = useState(false)
  const [type, setType] = useState<PresetType>(() => {
    if (!initial) return defaultType
    if (initial.type) return initial.type
    return presetTypes.find(k => usage?.[k]) ?? "fill"
  })
  const [name, setName] = useState(initial?.name ?? "")
  const [drafts, setDrafts] = useState(() => {
    const drafts = defaultDrafts()
    if (initial) {
      const { name: _name, ...fields } = portablePreset(initial)
      // A partial imported style should not acquire new overrides when renamed.
      const base = initial.type ? {} : drafts[type]
      return { ...drafts, [type]: { ...base, ...fields, type } }
    }
    return drafts
  })
  if (importing && picker && active) {
    return <ImportLibrary picker={picker} onAdded={onAdded} onBack={() => setImporting(false)} />
  }
  const value = drafts[type]
  const draft = { ...value, name: name.trim() }
  const conflict = presets.some(p => p.id !== initial?.id && p.name === draft.name)
  const valid = isStylePreset(draft) && !conflict
  const blocked = value.type === "line" && value.gradientColor ? incompatibleGradients : 0
  const updated = (usage?.[type] ?? 0) - blocked
  const unlinked = usage ? Object.values(usage).reduce((sum, count) => sum + count, 0) - updated : 0
  return (
    <form className="flex min-h-0 flex-col" onSubmit={event => {
      event.preventDefault()
      if (valid && active) save({
        ...portablePreset(draft), id: initial?.id ?? crypto.randomUUID(), ...(initial?.library && { library: initial.library }),
      })
    }}>
      <DialogBody>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ToggleGroup aria-label={t("Style type")} size="sm" className="max-w-full flex-wrap" value={[type]} spacing={0}
              onValueChange={([next]) => {
                const selected = presetTypes.find(item => item === next)
                if (selected) setType(selected)
              }}>
              {presetTypes.map(key => {
                const Icon = icons[key]
                return <ToggleGroupItem key={key} type="button" value={key}><Icon aria-hidden />{t(typeLabels[key])}</ToggleGroupItem>
              })}
            </ToggleGroup>
            {!initial && picker && (
              <Button type="button" variant="outline" size="sm" onClick={() => setImporting(true)}>
                <IconFileImport aria-hidden />{t("Import library")}
              </Button>
            )}
          </div>
          <Block wideMode label={t("Style name")} error={conflict ? { message: t("This style name is already in use.") } : undefined}>
            <Input placeholder={t(examples[type])} autoComplete="off" value={name} onChange={event => setName(event.target.value)} />
          </Block>
          <PresetSwatch preset={draft} large />
          <PresetOptions key={type} value={value} update={patch => setDrafts(prev => ({
            ...prev, [type]: { ...prev[type], ...patch },
          }))} />
          {updated > 0 && <Alert layout="inline">{t("Saving updates {{total}} linked layers.", { total: updated })}</Alert>}
          {unlinked > 0 && <Alert layout="inline" role="alert" variant="warning">
            {t("Saving unlinks {{total}} incompatible layers and keeps their appearance.", { total: unlinked })}
          </Alert>}
        </div>
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" type="button" />}>{t("Cancel")}</DialogClose>
        <Button type="submit" disabled={!valid}>{t("Save")}</Button>
      </DialogFooter>
    </form>
  )
}
