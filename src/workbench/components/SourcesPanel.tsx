import { Tabs, TabsList, TabsTrigger } from "../ui/components/tabs"
import FieldUrl from "./FieldUrl"
import SpriteEditor from "./SpriteEditor"
import React, { useState, useRef } from "react"
import { IconDots, IconTrash } from "@tabler/icons-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/components/dropdown-menu"
import { IconButton } from "../ui/components/icon-button"
import type { SourceSpecification } from "maplibre-gl"
import { useTranslation } from "react-i18next"

import { Button } from "../ui/components/button"
import { useConfirm } from "../ui/components/confirm-dialog"
import {
  StyleEditorPanelCard,
  StyleEditorPanelContent,
  StyleEditorPanelEmpty,
  StyleEditorPanelHeader,
  StyleEditorPanelRoot,
  StyleEditorPanelSection,
} from "../ui/blocks/style-editor-panel/index"
import ModalSourcesTypeEditor from "./modals/ModalSourcesTypeEditor"

import { getSourceEditorMode } from "../lib/source-editor-mode"

import { sourceReferences, deleteSource, changeSource } from "../lib/source"
import { type OnStyleChangedCallback, type StyleSpecificationWithId } from "../lib/definitions"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

type ActiveModalSourcesTypeEditorProps = {
  sourceId: string
  source: SourceSpecification
  layerCount: number
  onDelete(id: string): void
  onChange(src: SourceSpecification): void
}

const ActiveModalSourcesTypeEditor: React.FC<ActiveModalSourcesTypeEditorProps> = ({
  sourceId,
  source,
  layerCount,
  onDelete,
  onChange,
}) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const removeLabel = t("Remove '{{sourceId}}' source", { sourceId })

  return (
    <StyleEditorPanelCard
      title={sourceId}
      open={open}
      onOpenChange={setOpen}
      meta={
        <div className="flex items-center gap-1.5">
          <span className="text-body-sm tabular-nums text-muted-foreground" title={t("Layers")}>
            {t("{{count}} layers", { count: layerCount })}
          </span>
        </div>
      }
      action={
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <IconButton size="xs" aria-label={t("More actions")} title={t("More actions")} />
            }
          >
            <IconDots size={14} stroke={1.75} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[132px]">
            <DropdownMenuItem
              variant="destructive"
              aria-label={removeLabel}
              onClick={() => onDelete(sourceId)}
            >
              <IconTrash size={14} stroke={1.75} />
              {t("Remove")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      }
    >
      <ModalSourcesTypeEditor
        onChange={onChange}
        mode={getSourceEditorMode(source)}
        source={source}
      />
    </StyleEditorPanelCard>
  )
}

export type SourcesPanelProps = {
  mapStyle: StyleSpecificationWithId
  onStyleChanged: OnStyleChangedCallback
}

const SourcesPanel: React.FC<SourcesPanelProps> = ({ mapStyle, onStyleChanged }) => {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const currentStyle = useRef(mapStyle)
  currentStyle.current = mapStyle
  const [tab, setTab] = useState("data")

  const checkReferences = (sourceId: string) => {
    const references = sourceReferences(currentStyle.current, sourceId)
    if (references.length) {
      useEditorUiStore.getState().setInfos([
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

  const activeSources = Object.entries(mapStyle.sources).map(([sourceId, source]) => (
    <ActiveModalSourcesTypeEditor
      key={sourceId}
      sourceId={sourceId}
      source={source}
      layerCount={
        mapStyle.layers.filter((layer) => "source" in layer && layer.source === sourceId).length
      }
      onChange={(next) => onStyleChanged(changeSource(currentStyle.current, sourceId, next))}
      onDelete={handleDeleteSource}
    />
  ))

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader
        title={t("Data Sources")}
        actions={
          tab === "data" && (
            <Button
              type="button"
              size="sm"
              data-wd-key="sources:add-source"
              onClick={() => useEditorUiStore.getState().setModal("sources", true)}
            >
              {t("Add New Source")}
            </Button>
          )
        }
      />
      <StyleEditorPanelContent>
        <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
          <TabsList className="w-full">
            <TabsTrigger value="data">{t("Data Sources")}</TabsTrigger>
            <TabsTrigger value="sprites">{t("Sprites")}</TabsTrigger>
            <TabsTrigger value="fonts">{t("Fonts")}</TabsTrigger>
          </TabsList>
        </Tabs>
        {tab === "data" ? (
          <StyleEditorPanelSection title={t("Active Sources")} className="[&>h2]:border-b-0">
            {activeSources.length > 0 ? (
              <div className="space-y-2">{activeSources}</div>
            ) : (
              <StyleEditorPanelEmpty>{t("No active sources.")}</StyleEditorPanelEmpty>
            )}
          </StyleEditorPanelSection>
        ) : tab === "sprites" ? (
          <StyleEditorPanelSection title={t("Sprites")}>
            <SpriteEditor
              value={mapStyle.sprite}
              onChange={(sprite) => onStyleChanged({ ...currentStyle.current, sprite })}
            />
          </StyleEditorPanelSection>
        ) : (
          <StyleEditorPanelSection title={t("Fonts")}>
            <FieldUrl
              label={t("Glyphs URL")}
              value={mapStyle.glyphs ?? ""}
              onChange={(value) =>
                onStyleChanged({ ...currentStyle.current, glyphs: value || undefined })
              }
            />
          </StyleEditorPanelSection>
        )}
      </StyleEditorPanelContent>
    </StyleEditorPanelRoot>
  )
}

export default SourcesPanel
