import { editableLayers, type StyleLibraryImportContext, type StyleLibrarySaveContext } from "../lib/style-library"
import type { ProjectPicker } from "./ResourceAddTabs"
import { BufferTarget } from "./WorkbenchBuffers"
import React, { useState, useRef } from "react"
import { IconDatabase, IconDots, IconSettings, IconPlus, IconTrash } from "@tabler/icons-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/components/dropdown-menu"
import type { SourceSpecification } from "maplibre-gl"
import { useTranslation } from "react-i18next"

import { Dialog, DialogBody, DialogContent, DialogFooter } from "../ui/components/dialog"
import { Button } from "../ui/components/button"
import { Tag } from "../ui/components/tag"
import { useConfirm } from "../ui/components/confirm-dialog"
import {
  StyleEditorPanelCard,
  StyleEditorPanelContent,
  StyleEditorPanelEmpty,
  StyleEditorPanelHeader,
  StyleEditorPanelRoot,
  StyleEditorPanelSection,
} from "../ui/blocks/style-editor-panel/index"
import ModalSourcesTypeEditor, { SourceAdvancedSettings } from "./modals/ModalSourcesTypeEditor"

import { getSourceEditorMode } from "../lib/source-editor-mode"

import { sourceReferences, sourceLayerCounts, deleteSource, changeSource } from "../lib/source"
import { type OnStyleChangedCallback, type StyleSpecificationWithId } from "../lib/definitions"
import { useEditorUiApi, useEditorUiStore } from "../lib/store/editor-ui-store"

type ActiveModalSourcesTypeEditorProps = {
  sourceId: string
  label?: string
  source: SourceSpecification
  layerCount: number
  onDelete(id: string): void
  onChange(src: SourceSpecification): void
}

const ActiveModalSourcesTypeEditor: React.FC<ActiveModalSourcesTypeEditorProps> = ({
  sourceId,
  label,
  source,
  layerCount,
  onDelete,
  onChange,
}) => {
  const { t } = useTranslation()
  const [invalidFilter, setInvalidFilter] = useState(false)
  const [draft, setDraft] = useState<SourceSpecification | null>(null)
  const [advanced, setAdvanced] = useState(false)
  const openEditor = (showAdvanced: boolean) => {
    setInvalidFilter(false)
    setAdvanced(showAdvanced)
    setDraft(structuredClone(source))
  }
  const removeLabel = t("Remove '{{sourceId}}' source", { sourceId })

  return (
    <>
      <StyleEditorPanelCard
        title={label ? `${label} · ${sourceId}` : sourceId}
        icon={<IconDatabase size={19} stroke={1.7} />}
        subtitle={source.type === "geojson" ? "GeoJSON" : source.type.toUpperCase()}
        onOpenDialog={() => openEditor(false)}
        meta={
          <Tag color="gray" size="sm" numeric>
            {t("{{count}} layers", { count: layerCount })}
          </Tag>
        }
        action={
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t("More actions")}
                  title={t("More actions")}
                />
              }
            >
              <IconDots size={14} stroke={1.75} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-33">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => openEditor(true)}>
                  <IconSettings size={14} stroke={1.75} />
                  {t("Advanced settings")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  aria-label={removeLabel}
                  onClick={() => onDelete(sourceId)}
                >
                  <IconTrash size={14} stroke={1.75} />
                  {t("Remove")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <Dialog open={draft !== null} onOpenChange={(open) => { if (!open) setDraft(null) }}>
        <DialogContent
          width={advanced ? "48rem" : "42rem"}
          title={advanced
            ? t("Advanced settings: {{sourceId}}", { sourceId })
            : t("Edit source: {{sourceId}}", { sourceId })}
        >
          <DialogBody>
            <BufferTarget value={["source", sourceId]}>
              {draft && (advanced ? (
                <SourceAdvancedSettings
                  onInvalid={setInvalidFilter}
                  value={draft}
                  onChange={(next) => setDraft(next as SourceSpecification)}
                />
              ) : (
                <ModalSourcesTypeEditor
                  basicOnly
                  onChange={setDraft}
                  mode={getSourceEditorMode(source)}
                  source={draft}
                />
              ))}
            </BufferTarget>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>{t("Cancel")}</Button>
            <Button disabled={advanced && invalidFilter} onClick={() => {
              if (draft) onChange(draft)
              setDraft(null)
            }}>
              {t("Save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export type SourcesPanelProps = {
  mapStyle: StyleSpecificationWithId
  onStyleChanged: OnStyleChangedCallback
  onRetryMetadata?: () => void
  sourceLabels?: Readonly<Record<string, string>>
  project?: ProjectPicker
  libraryImport?: {
    context: ProjectPicker["context"]
    render?(context: StyleLibraryImportContext): React.ReactElement | null
  }
  styleLibrarySave?(context: StyleLibrarySaveContext): React.ReactElement | null
}

const SourcesPanel: React.FC<SourcesPanelProps> = ({
  mapStyle, onStyleChanged, onRetryMetadata, sourceLabels,
}) => {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const uiStore = useEditorUiApi()
  const metadataFailed = useEditorUiStore((state) =>
    Object.values(state.sources).some((source) => source.metadataLoadFailed),
  )
  const currentStyle = useRef(mapStyle)
  React.useLayoutEffect(() => { currentStyle.current = mapStyle }, [mapStyle])

  const checkReferences = (sourceId: string) => {
    const references = sourceReferences(currentStyle.current, sourceId)
    if (references.length) {
      uiStore.getState().setInfos([
        t("Remove source references first: {{references}}", {
          references: references.join(", "),
        }),
      ])
    }
    return references.length > 0
  }

  const handleDeleteSource = async (sourceId: string) => {
    if (checkReferences(sourceId)) return
    const selected = currentStyle.current.sources[sourceId]
    const ok = await confirm({
      title: t("Remove '{{sourceId}}' source", { sourceId }),
      description: t("Remove this unused source from the style?"),
      variant: "destructive",
      confirmText: t("Remove"),
      cancelText: t("Cancel"),
    })
    if (ok && currentStyle.current.sources[sourceId] === selected && !checkReferences(sourceId)) {
      onStyleChanged(deleteSource(currentStyle.current, sourceId))
    }
  }

  const sourceNames = useEditorUiStore((state) => state.sourceNames)
  const layerCounts = React.useMemo(() => sourceLayerCounts(editableLayers(mapStyle.layers).layers), [mapStyle.layers])
  const activeSources = Object.entries(mapStyle.sources).filter(([key]) =>
    !Object.hasOwn(sourceNames, key) || (sourceLabels && Object.hasOwn(sourceLabels, key)),
  ).map(([sourceId, source]) => (
    <ActiveModalSourcesTypeEditor
      key={sourceId}
      sourceId={sourceId}
      label={sourceLabels && Object.hasOwn(sourceLabels, sourceId) ? sourceLabels[sourceId] : undefined}
      source={source}
      layerCount={layerCounts.get(sourceId) ?? 0}
      onChange={(next) => onStyleChanged(changeSource(currentStyle.current, sourceId, next))}
      onDelete={handleDeleteSource}
    />
  ))

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader
        title={t("Data Sources")}
        actions={
          <Button
            type="button"
            size="sm"
            data-wd-key="sources:add-source"
            onClick={() => uiStore.getState().setModal("sources", true)}
          >
            <IconPlus data-icon="inline-start" aria-hidden="true" />
            {t("Add New Source")}
          </Button>
        }
      />
      <StyleEditorPanelContent>
        <StyleEditorPanelSection>
          {metadataFailed && onRetryMetadata && (
            <Button type="button" variant="outline" size="sm" onClick={onRetryMetadata}>
              {t("Retry source metadata")}
            </Button>
          )}
          {activeSources.length > 0 ? (
            <div className="flex flex-col gap-2">{activeSources}</div>
          ) : (
            <StyleEditorPanelEmpty
              icon={<IconDatabase size={28} stroke={1.5} />}
              hint={t("Add a data source to create layers from it.")}
            >
              {t("No active sources.")}
            </StyleEditorPanelEmpty>
          )}
        </StyleEditorPanelSection>
      </StyleEditorPanelContent>
    </StyleEditorPanelRoot>
  )
}

export default SourcesPanel
