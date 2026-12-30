import { IconCloudUpload, IconDots, IconDownload, IconFileImport, IconPalette, IconPlus, IconTrash } from "@tabler/icons-react"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  addStyleLibrary, isPresetColor, isStylePreset, parseStyleLibrary, portablePreset, presetId, readPresets, removePreset, savePreset,
  type SavedPreset, type StyleLibrary, type StylePreset,
} from "../lib/style-library"
import {
  StyleEditorPanelCard, StyleEditorPanelContent, StyleEditorPanelEmpty, StyleEditorPanelHeader,
  StyleEditorPanelRoot, StyleEditorPanelSection,
} from "../ui/blocks/style-editor-panel"
import { Button } from "../ui/components/button"
import { ConfirmDialog } from "../ui/components/confirm-dialog"
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "../ui/components/dialog"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "../ui/components/dropdown-menu"
import { Input } from "../ui/components/input"
import { Textarea } from "../ui/components/textarea"
import { Tooltip } from "../ui/components/tooltip"
import { PresetColor, PresetSwatch, StrokeFields } from "./PresetFields"
import ResourceAddTabs from "./ResourceAddTabs"
import type { SourcesPanelProps } from "./SourcesPanel"

type PanelDialog =
  | { type: "edit"; preset?: SavedPreset }
  | { type: "remove"; preset: SavedPreset }
  | { type: "import" }
  | { type: "share"; library: StyleLibrary }

function downloadLibrary(library: StyleLibrary) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(library, null, 2)], { type: "application/json" }))
  const link = document.createElement("a")
  link.href = url
  link.download = library.name.replace(/[^\p{L}\p{N}_-]/gu, "_") + ".styles.json"
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function PresetForm({ initial, presets, usage, save }: {
  initial?: SavedPreset
  presets: SavedPreset[]
  usage: number
  save(value: SavedPreset): void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<StylePreset>(initial ?? {
    name: "", fillColor: "#B1DDF4", strokeColor: "#3881AA", strokeWidth: 1.5,
  })
  const name = draft.name.trim()
  const conflict = presets.some(p => p.id !== initial?.id && p.name === name)
  const valid = isStylePreset(draft) && !conflict
  return (
    <form onSubmit={event => {
      event.preventDefault()
      if (valid) save({ ...draft, name, id: initial?.id ?? crypto.randomUUID() })
    }}>
      <DialogBody>
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-body-sm-medium">
            {t("Style name")}
            <Input placeholder={t("e.g. Park boundary")} autoComplete="off" value={draft.name} aria-invalid={conflict}
              onChange={event => setDraft({ ...draft, name: event.target.value })} />
          </label>
          {conflict && <p role="alert" className="text-body-sm text-destructive">{t("This style name is already in use.")}</p>}
          <div className="flex items-center justify-around gap-4 rounded-md border border-border bg-muted/30 p-3">
            <svg aria-hidden="true" viewBox="0 0 256 64" className="h-16 w-full" strokeLinejoin="round"
              fill={isPresetColor(draft.fillColor) ? draft.fillColor : "none"}
              stroke={isPresetColor(draft.strokeColor) ? draft.strokeColor : "none"} strokeWidth={Math.min(draft.strokeWidth, 14)}>
              <path d="M14 22 49 9 82 18 78 49 37 55 11 45Z" />
              <circle cx="131" cy="32" r="21" />
              <path d="M181 49 203 24 220 33 245 10" strokeLinecap="round" fill="none" />
            </svg>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <PresetColor label={t("Fill color")} color={draft.fillColor} onChange={fillColor => setDraft({ ...draft, fillColor })} />
            <StrokeFields stroke={draft} onChange={stroke => setDraft({ ...draft, ...stroke })} />
          </div>
          <p className="text-body-sm text-muted-foreground">
            {usage ? t("Saving updates {{total}} linked layers.", { total: usage }) : t("Lines use the border color and width.")}
          </p>
        </div>
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" type="button" />}>{t("Cancel")}</DialogClose>
        <Button type="submit" disabled={!valid}>{t("Save")}</Button>
      </DialogFooter>
    </form>
  )
}

function ImportLibrary({ onImport }: { onImport(library: StyleLibrary): void }) {
  const { t } = useTranslation()
  const [text, setText] = useState("")
  const [error, setError] = useState(false)
  const library = useMemo(() => {
    try { return parseStyleLibrary(JSON.parse(text)) }
    catch { return null }
  }, [text])
  return (
    <>
      <DialogBody>
        <div className="flex flex-col gap-3">
          <Input type="file" accept=".json,application/json" aria-label={t("Style library file")}
            onChange={async event => {
              const file = event.target.files?.[0]
              if (!file) return
              try { setText(await file.text()); setError(false) }
              catch { setText(""); setError(true) }
            }} />
          <Textarea aria-label={t("Style library JSON")} placeholder={t("Or paste the style library JSON here")}
            className="max-h-48" value={text} onChange={e => { setError(false); setText(e.target.value) }} />
          {library ? (
            <div className="flex flex-col gap-2">
              <strong className="truncate">{library.name} · {library.presets.length}</strong>
              <div className="flex flex-wrap gap-1">
                {library.presets.slice(0, 12).map(p => <PresetSwatch key={p.name} preset={p} />)}
              </div>
            </div>
          ) : (error || text) && <p role="alert" className="text-destructive">{t("Invalid style library file.")}</p>}
        </div>
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>{t("Cancel")}</DialogClose>
        <Button disabled={!library} onClick={() => library && onImport(library)}>{t("Import library")}</Button>
      </DialogFooter>
    </>
  )
}

export default function StyleLibraryPanel({ mapStyle, project, styleLibrarySave, onStyleChanged }: SourcesPanelProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState("")
  const [dialog, setDialog] = useState<PanelDialog>()
  const presets = useMemo(() => readPresets(mapStyle.metadata), [mapStyle.metadata])
  const counts = useMemo(() => {
    const uses = new Map<string, number>()
    for (const layer of mapStyle.layers) {
      const id = presetId(layer)
      if (id) uses.set(id, (uses.get(id) ?? 0) + 1)
    }
    return uses
  }, [mapStyle.layers])
  const groups = new Map<string, SavedPreset[]>()
  for (const preset of presets) {
    const group = preset.library || t("Current map")
    if (![preset.name, group].some(v => v.toLowerCase().includes(search.trim().toLowerCase()))) continue
    const items = groups.get(group) ?? []
    items.push(preset)
    groups.set(group, items)
  }
  const name = mapStyle.name?.trim() || t("Style library")
  const library = parseStyleLibrary({ name, presets })
  const close = () => setDialog(current => current === dialog ? undefined : current)
  const commit = (style: typeof mapStyle) => {
    onStyleChanged(style)
    setSearch("")
    close()
  }
  const editing = dialog?.type === "edit" ? dialog.preset : undefined
  const title = dialog?.type === "share" ? t("Save to project") : dialog?.type === "import" ? t("Import library")
    : editing ? t("Edit style") : t("Add style")

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader title={t("Style library")} actions={
        <Button type="button" size="sm" onClick={() => setDialog({ type: "edit" })}>
          <IconPlus data-icon="inline-start" aria-hidden />{t("Add style")}
        </Button>
      } />
      <StyleEditorPanelContent>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setDialog({ type: "import" })}>
            <IconFileImport aria-hidden />{t("Import library")}
          </Button>
          {library && <>
            <Tooltip content={t("Export library")}>
              <Button size="icon-sm" variant="outline" aria-label={t("Export library")} onClick={() => downloadLibrary(library)}>
                <IconDownload aria-hidden />
              </Button>
            </Tooltip>
            {styleLibrarySave && (
              <Button size="sm" variant="outline" onClick={() => setDialog({ type: "share", library })}>
                <IconCloudUpload aria-hidden />{t("Save to project")}
              </Button>
            )}
          </>}
        </div>
        {presets.length ? (
          <Input type="search" placeholder={t("Search styles")} aria-label={t("Search styles")} value={search}
            onChange={event => setSearch(event.target.value)} />
        ) : (
          <StyleEditorPanelEmpty icon={<IconPalette size={28} stroke={1.5} />}
            hint={t("Save a fill and border together, then choose the style on a fill, circle or line layer.")}>
            {t("No styles yet.")}
          </StyleEditorPanelEmpty>
        )}
        {presets.length > 0 && !groups.size && <StyleEditorPanelEmpty>{t("No matching styles.")}</StyleEditorPanelEmpty>}
        {[...groups].map(([group, items]) => (
          <StyleEditorPanelSection key={group} title={group}>
            {items.map(preset => {
              const usage = counts.get(preset.id) ?? 0
              return (
                <StyleEditorPanelCard key={preset.id} title={preset.name}
                  icon={<PresetSwatch preset={preset} />}
                  subtitle={preset.fillColor + " · " + preset.strokeColor + " · " + preset.strokeWidth + " px"}
                  meta={usage > 0 && <span className="text-body-sm text-muted-foreground">{t("{{count}} layers", { count: usage })}</span>}
                  onOpenDialog={() => setDialog({ type: "edit", preset })}
                  action={
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost"
                        aria-label={t("Actions for {{name}}", { name: preset.name })} />}>
                        <IconDots aria-hidden />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuGroup>
                          <DropdownMenuItem onClick={() => setDialog({ type: "edit", preset })}>{t("Edit style")}</DropdownMenuItem>
                          {styleLibrarySave && (
                            <DropdownMenuItem onClick={() => setDialog({
                              type: "share", library: { name, presets: [portablePreset(preset)] },
                            })}>
                              <IconCloudUpload />{t("Save to project")}
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => setDialog({ type: "remove", preset })}>
                            <IconTrash />{t("Remove")}
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  }
                />
              )
            })}
          </StyleEditorPanelSection>
        ))}
      </StyleEditorPanelContent>
      {dialog?.type === "remove" ? (
        <ConfirmDialog open title={t("Remove {{name}}?", { name: dialog.preset.name })}
          description={t("Linked layers will keep their current appearance.")}
          confirmText={t("Remove")} cancelText={t("Cancel")} variant="destructive"
          onOpenChange={open => { if (!open) close() }} onConfirm={() => commit(removePreset(mapStyle, dialog.preset.id))} />
      ) : dialog && (
        <Dialog open onOpenChange={open => { if (!open) close() }}>
          <DialogContent title={title} width={510}>
            {dialog.type === "share" ? (
              <DialogBody>
                {styleLibrarySave?.({ library: dialog.library, close }) ?? t("Project library unavailable.")}
              </DialogBody>
            ) : dialog.type === "import" ? (
              <ImportLibrary onImport={data => commit(addStyleLibrary(mapStyle, data))} />
            ) : (
              <ResourceAddTabs project={editing ? undefined : project} onAdded={() => { setSearch(""); close() }} inset>
                <PresetForm initial={editing} presets={presets} usage={editing && counts.get(editing.id) || 0}
                  save={value => commit(savePreset(mapStyle, value))} />
              </ResourceAddTabs>
            )}
          </DialogContent>
        </Dialog>
      )}
    </StyleEditorPanelRoot>
  )
}
