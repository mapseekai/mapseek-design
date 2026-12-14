import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import React, { useState, useCallback, useMemo } from "react"
import { IconTrash } from "@tabler/icons-react"
import {
  StyleEditorModalSection,
  StyleEditorModalSourceCard,
} from "../../ui/blocks/style-editor-modal/index"
import latest from "../../../style-spec"
import type {
  GeoJSONSourceSpecification,
  RasterDEMSourceSpecification,
  RasterSourceSpecification,
  SourceSpecification,
  VectorSourceSpecification,
} from "maplibre-gl"
import { useTranslation } from "react-i18next"

import Modal from "./Modal"
import { Button } from "../../ui/components/button"
import FieldString from "../FieldString"
import FieldSelect from "../FieldSelect"
import ModalSourcesTypeEditor from "./ModalSourcesTypeEditor"

import { getSourceEditorMode, type EditorMode } from "../../lib/source-editor-mode"

import style from "../../lib/style"
import { deleteSource, addSource, changeSource } from "../../lib/source"
import { type OnStyleChangedCallback, type StyleSpecificationWithId } from "../../lib/definitions"

type ActiveModalSourcesTypeEditorProps = {
  sourceId: string
  source: SourceSpecification
  onDelete(id: string): void
  onChange(src: SourceSpecification): void
}

const ActiveModalSourcesTypeEditor: React.FC<ActiveModalSourcesTypeEditorProps> = ({
  sourceId,
  source,
  onDelete,
  onChange,
}) => {
  const { t } = useTranslation()
  return (
    <StyleEditorModalSourceCard
      title={`#${sourceId}`}
      action={
        <Button
          type="button"
          size="sm"
          aria-label={t("Remove '{{sourceId}}' source", { sourceId })}
          variant="destructive"
          onClick={() => onDelete(sourceId)}
        >
          <IconTrash stroke={1.75} className="size-5" />
        </Button>
      }
    >
      <ModalSourcesTypeEditor
        onChange={onChange}
        mode={getSourceEditorMode(source)}
        source={source}
      />
    </StyleEditorModalSourceCard>
  )
}

type AddSourceProps = {
  existingSourceIds?: string[]
  onAdd(id: string, source: SourceSpecification): void
}

export const AddSource: React.FC<AddSourceProps> = ({ onAdd, existingSourceIds = [] }) => {
  const { t } = useTranslation()
  const [sourceId, setSourceId] = useState(() => style.generateId())
  const [mode, setMode] = useState<EditorMode>("tilejson_vector")

  const defaultSource = useCallback(
    (mode: EditorMode, currentSource?: SourceSpecification): SourceSpecification => {
      const { protocol } = window.location
      const baseSource = (currentSource ?? {}) as Partial<
        VectorSourceSpecification &
          RasterSourceSpecification &
          RasterDEMSourceSpecification &
          GeoJSONSourceSpecification
      >

      switch (mode) {
        case "pmtiles_vector":
          return {
            type: "vector",
            url: `${protocol}//localhost:3000/file.pmtiles`,
          }
        case "geojson_url":
          return {
            type: "geojson",
            data: `${protocol}//localhost:3000/geojson.json`,
          }
        case "geojson_json":
          return {
            type: "geojson",
            cluster: (baseSource as GeoJSONSourceSpecification).cluster || false,
            data: { type: "FeatureCollection", features: [] },
          }
        case "tilejson_vector":
          return {
            type: "vector",
            url:
              (baseSource as VectorSourceSpecification).url ||
              `${protocol}//localhost:3000/tilejson.json`,
          }
        case "tile_vector":
          return {
            type: "vector",
            tiles: (baseSource as VectorSourceSpecification).tiles || [
              `${protocol}//localhost:3000/{x}/{y}/{z}.pbf`,
            ],
            minzoom: (baseSource as VectorSourceSpecification).minzoom || 0,
            maxzoom: (baseSource as VectorSourceSpecification).maxzoom ?? 14,
            scheme: (baseSource as VectorSourceSpecification).scheme || "xyz",
          }
        case "tilejson_raster":
          return {
            type: "raster",
            url:
              (baseSource as RasterSourceSpecification).url ||
              `${protocol}//localhost:3000/tilejson.json`,
          }
        case "tile_raster":
          return {
            type: "raster",
            tiles: (baseSource as RasterSourceSpecification).tiles || [
              `${protocol}//localhost:3000/{x}/{y}/{z}.png`,
            ],
            minzoom: (baseSource as RasterSourceSpecification).minzoom || 0,
            maxzoom: (baseSource as RasterSourceSpecification).maxzoom ?? 14,
            scheme: (baseSource as RasterSourceSpecification).scheme || "xyz",
            tileSize: (baseSource as RasterSourceSpecification).tileSize || 512,
          }
        case "tilejson_raster-dem":
          return {
            type: "raster-dem",
            url:
              (baseSource as RasterDEMSourceSpecification).url ||
              `${protocol}//localhost:3000/tilejson.json`,
          }
        case "tilexyz_raster-dem":
          return {
            type: "raster-dem",
            tiles: (baseSource as RasterDEMSourceSpecification).tiles || [
              `${protocol}//localhost:3000/{x}/{y}/{z}.png`,
            ],
            minzoom: (baseSource as RasterDEMSourceSpecification).minzoom || 0,
            maxzoom: (baseSource as RasterDEMSourceSpecification).maxzoom ?? 14,
            tileSize: (baseSource as RasterDEMSourceSpecification).tileSize || 512,
          }
        case "image":
          return {
            type: "image",
            url: `${protocol}//localhost:3000/image.png`,
            coordinates: [
              [0, 0],
              [0, 0],
              [0, 0],
              [0, 0],
            ],
          }
        case "video":
          return {
            type: "video",
            urls: [`${protocol}//localhost:3000/movie.mp4`],
            coordinates: [
              [0, 0],
              [0, 0],
              [0, 0],
              [0, 0],
            ],
          }
        default:
          return { type: "vector" }
      }
    },
    [],
  )

  const [source, setSource] = useState<SourceSpecification>(() => defaultSource("tilejson_vector"))

  const handleModeChange = (newMode: string) => {
    const editorMode = newMode as EditorMode
    setMode(editorMode)
    setSource(defaultSource(editorMode, source))
  }

  const handleAdd = () => {
    if (!sourceId.trim() || existingSourceIds.includes(sourceId)) {
      useEditorUiStore.getState().setInfos([t("Source ID must be nonempty and unique.")])
      return
    }
    const errors = validateStyleMin({ version: 8, sources: { [sourceId]: source }, layers: [] })
    if (errors.length) {
      useEditorUiStore.getState().setInfos(errors.map((error) => error.message))
      return
    }
    onAdd(sourceId, source)
  }

  const sourceTypeFieldSpec = useMemo(
    () => ({
      doc: latest.source_vector.type.doc,
    }),
    [],
  )

  return (
    <div className="mt-4 flex flex-col gap-4 border-t pt-2">
      <FieldString
        label={t("Source ID")}
        fieldSpec={{
          doc: t(
            "Unique ID that identifies the source and is used in the layer to reference the source.",
          ),
        }}
        value={sourceId}
        onChange={(v) => setSourceId(v ?? "")}
        data-wd-key="modal:sources.add.source_id"
      />
      <FieldSelect
        label={t("Source Type")}
        fieldSpec={sourceTypeFieldSpec}
        options={[
          ["geojson_json", t("GeoJSON (JSON)")],
          ["geojson_url", t("GeoJSON (URL)")],
          ["tilejson_vector", t("Vector (TileJSON URL)")],
          ["tile_vector", t("Vector (Tile URLs)")],
          ["tilejson_raster", t("Raster (TileJSON URL)")],
          ["tile_raster", t("Raster (Tile URLs)")],
          ["tilejson_raster-dem", t("Raster DEM (TileJSON URL)")],
          ["tilexyz_raster-dem", t("Raster DEM (XYZ URLs)")],
          ["pmtiles_vector", t("Vector (PMTiles)")],
          ["image", t("Image")],
          ["video", t("Video")],
        ]}
        onChange={handleModeChange}
        value={mode as string}
        data-wd-key="modal:sources.add.source_type"
      />
      <ModalSourcesTypeEditor onChange={(src) => setSource(src)} mode={mode} source={source} />
      <Button
        type="button"
        size="sm"
        variant="subtle"
        className="w-full justify-center"
        onClick={handleAdd}
        data-wd-key="modal:sources.add.add_source"
      >
        {t("Add Source")}
      </Button>
    </div>
  )
}

export type ModalSourcesProps = {
  mapStyle: StyleSpecificationWithId
  isOpen: boolean
  onOpenToggle(): void
  onStyleChanged: OnStyleChangedCallback
}

const ModalSources: React.FC<ModalSourcesProps> = ({
  mapStyle,
  isOpen,
  onOpenToggle,
  onStyleChanged,
}) => {
  const { t } = useTranslation()

  const activeSources = useMemo(
    () =>
      Object.keys(mapStyle.sources).map((sourceId) => {
        const source = mapStyle.sources[sourceId]
        return (
          <ActiveModalSourcesTypeEditor
            key={sourceId}
            sourceId={sourceId}
            source={source}
            onChange={(src) => onStyleChanged(changeSource(mapStyle, sourceId, src))}
            onDelete={() => {
              try {
                onStyleChanged(deleteSource(mapStyle, sourceId))
              } catch (error) {
                useEditorUiStore.getState().setInfos([String(error)])
              }
            }}
          />
        )
      }),
    [mapStyle, onStyleChanged],
  )

  return (
    <Modal
      data-wd-key="modal:sources"
      isOpen={isOpen}
      onOpenToggle={onOpenToggle}
      title={t("Sources")}
    >
      <StyleEditorModalSection title={t("Active Sources")}>
        <div className="flex flex-col gap-2">{activeSources}</div>
      </StyleEditorModalSection>

      <StyleEditorModalSection
        title={t("Add New Source")}
        description={t(
          "Add a new source to your style. You can only choose the source type and id at creation time!",
        )}
      >
        <AddSource
          existingSourceIds={Object.keys(mapStyle.sources)}
          onAdd={(sourceId, source) => onStyleChanged(addSource(mapStyle, sourceId, source))}
        />
      </StyleEditorModalSection>
    </Modal>
  )
}

export default ModalSources
