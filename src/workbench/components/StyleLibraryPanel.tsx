import { IconCloudUpload, IconDots, IconDownload, IconPalette, IconPlus, IconTrash } from "@tabler/icons-react"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  addStyleLibrary, parseStyleLibrary, portablePreset, presetId, readPresets, removePreset, savePreset,
  type SavedPreset, type StyleLibrary,
} from "../lib/style-library"
import {
  StyleEditorPanelCard, StyleEditorPanelContent, StyleEditorPanelEmpty, StyleEditorPanelHeader,
  StyleEditorPanelRoot, StyleEditorPanelSection,
} from "../ui/blocks/style-editor-panel"
import { Alert } from "../ui/components/alert"
import { Button } from "../ui/components/button"
import { ConfirmDialog } from "../ui/components/confirm-dialog"
import { Dialog, DialogBody, DialogContent } from "../ui/components/dialog"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "../ui/components/dropdown-menu"
import { Input } from "../ui/components/input"
import { Select } from "../ui/components/select"
import { Tooltip } from "../ui/components/tooltip"
import StylePresetForm, { type Usage } from "./StylePresetForm"
import { PresetSwatch, typeLabels, lineLabels, sizeLabel } from "./PresetSwatch"
import { presetTypeForLayer, presetTypes, type PresetType } from "../lib/style-preset"
import ResourceAddTabs, { type ProjectPicker } from "./ResourceAddTabs"
import type { SourcesPanelProps } from "./SourcesPanel"

type PanelDialog =
  | { type: "edit"; preset?: SavedPreset }
  | { type: "remove"; preset: SavedPreset }
  | { type: "share"; library: StyleLibrary }

function downloadLibrary(library: StyleLibrary) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(library, null, 2)], { type: "application/json" }))
  const link = document.createElement("a")
  link.href = url
  link.download = library.name.replace(/[^\p{L}\p{N}_-]/gu, "_") + ".styles.json"
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Both host slots share the project tab and its visit-scoped commit.
function styleProjectPicker(project: ProjectPicker | undefined, importer: SourcesPanelProps["libraryImport"]): ProjectPicker | undefined {
  const renderImport = importer?.render
  if (!renderImport) return project
  return {
    context: importer.context,
    render(context) {
      const picker = project?.render(context)
      const custom = renderImport({
        canEdit: context.canEdit,
        commit(data) {
          if (!context.canEdit || !parseStyleLibrary(data)) return false
          const style = context.style
          const next = addStyleLibrary(style, data)
          return next !== style && context.commit(next)
        },
      })
      if (!picker) return custom
      if (!custom) return picker
      return <div className="flex flex-col gap-3">{picker}{custom}</div>
    },
  }
}

export default function StyleLibraryPanel({ mapStyle, project, libraryImport, styleLibrarySave, onStyleChanged }: SourcesPanelProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<"all" | PresetType>("all")
  const [dialog, setDialog] = useState<PanelDialog>()
  const presets = useMemo(() => readPresets(mapStyle.metadata), [mapStyle.metadata])
  const { counts, incompatibleGradients } = useMemo(() => {
    const incompatibleGradients = new Map<string, number>()
    const uses = new Map<string, Usage>()
    for (const layer of mapStyle.layers) {
      const id = presetId(layer)
      const type = presetTypeForLayer(layer.type)
      if (!id || !type) continue
      const usage = uses.get(id) ?? { point: 0, fill: 0, line: 0, text: 0 }
      usage[type]++
      if (layer.type === "line" && mapStyle.sources[layer.source]?.type !== "geojson") {
        incompatibleGradients.set(id, (incompatibleGradients.get(id) ?? 0) + 1)
      }
      uses.set(id, usage)
    }
    return { counts: uses, incompatibleGradients }
  }, [mapStyle.layers, mapStyle.sources])
  const groups = new Map<string, SavedPreset[]>()
  const query = search.trim().toLowerCase()
  for (const preset of presets) {
    if (filter !== "all" && preset.type !== filter && (preset.type || filter === "text")) continue
    const group = preset.library || t("Current map")
    if (![preset.name, group].some(v => v.toLowerCase().includes(query))) continue
    const items = groups.get(group) ?? []
    items.push(preset)
    groups.set(group, items)
  }
  const name = mapStyle.name?.trim() || t("Style library")
  const library = useMemo(() => parseStyleLibrary({ name, presets }), [name, presets])
  const close = () => setDialog(current => current === dialog ? undefined : current)
  const onAdded = () => {
    setFilter("all")
    setSearch("")
    close()
  }
  const commit = (style: typeof mapStyle) => {
    onStyleChanged(style)
    onAdded()
  }
  const editing = dialog?.type === "edit" ? dialog.preset : undefined
  const title = dialog?.type === "share" ? t("Save to project") : editing ? t("Edit style") : t("Add style")

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader title={t("Style library")} actions={
        <Button type="button" size="sm" onClick={() => setDialog({ type: "edit" })}>
          <IconPlus data-icon="inline-start" aria-hidden />{t("Add style")}
        </Button>
      } />
      <StyleEditorPanelContent>
        {library && (
          <div className="flex flex-wrap items-center gap-2">
            <Select size="sm" width="content" className="me-auto" aria-label={t("Style type")} value={filter}
              onValueChange={next => {
                const selected = presetTypes.find(k => k === next)
                setFilter(selected ?? "all")
              }}>
              <Select.Item value="all">{t("All")}</Select.Item>
              {presetTypes.map(type => <Select.Item key={type} value={type}>{t(typeLabels[type])}</Select.Item>)}
            </Select>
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
          </div>
        )}
        {presets.length ? (
          <Input controlSize="sm" type="search" placeholder={t("Search styles")} aria-label={t("Search styles")} value={search}
            onChange={event => setSearch(event.target.value)} />
        ) : (
          <StyleEditorPanelEmpty icon={<IconPalette size={28} stroke={1.5} />}
            hint={t("Add point, line, area and text styles to reuse on compatible layers.")}>
            {t("No styles yet.")}
          </StyleEditorPanelEmpty>
        )}
        {presets.length > 0 && !groups.size && <StyleEditorPanelEmpty>{t("No matching styles.")}</StyleEditorPanelEmpty>}
        {[...groups].map(([group, items]) => (
          <StyleEditorPanelSection key={group} title={group}>
            {items.map(preset => {
              const count = counts.get(preset.id)
              const usage = count ? Object.values(count).reduce((sum, n) => sum + n, 0) : 0
              const label = preset.type ? t(typeLabels[preset.type]) : t("Shared style")
              const detail = preset.type === "text" ? preset.textColor : preset.type === "point" ? preset.fillColor
                : preset.lineStyle ? t(lineLabels[preset.lineStyle]) : preset.strokeColor
              return (
                <StyleEditorPanelCard key={preset.id} title={preset.name}
                  icon={<PresetSwatch preset={preset} />}
                  subtitle={[label, detail, sizeLabel(preset)].join(" · ")}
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
          <DialogContent title={title} width={dialog.type === "edit" ? 590 : 510}>
            {dialog.type === "share" ? (
              <DialogBody>
                {styleLibrarySave?.({ library: dialog.library, close }) ?? <Alert variant="warning" layout="inline">{t("Project library unavailable.")}</Alert>}
              </DialogBody>
            ) : (
              <ResourceAddTabs project={editing ? undefined : styleProjectPicker(project, libraryImport)} onAdded={onAdded} inset>
                {active => (
                  <StylePresetForm defaultType={filter === "all" ? "fill" : filter} initial={editing} presets={presets}
                    usage={editing && counts.get(editing.id)}
                    incompatibleGradients={editing && incompatibleGradients.get(editing.id)}
                    active={active} save={value => commit(savePreset(mapStyle, value))} />
                )}
              </ResourceAddTabs>
            )}
          </DialogContent>
        </Dialog>
      )}
    </StyleEditorPanelRoot>
  )
}
