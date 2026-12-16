import React from "react"
import { type LayerSpecification, type BackgroundLayerSpecification } from "maplibre-gl"
import { type SourceSpecification } from "maplibre-gl"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import FieldId from "../FieldId"
import FieldType from "../FieldType"
import FieldSource from "../FieldSource"
import FieldSourceLayer from "../FieldSourceLayer"
import { LayerZoomRange } from "./LayerZoomRange"
import { changeType } from "../../lib/layer"
import {
  acceptsSource,
  needsSourceLayer,
  compatibleLayerTypes,
} from "../../lib/source-compatibility"
import { type MappedLayerErrors } from "../../lib/definitions"

type LayerEditorLayerProps = {
  layer: LayerSpecification
  layerIndex: number
  sources: { [key: string]: SourceSpecification & { layers: string[] } }
  errors: MappedLayerErrors
  /** `data`: source and source-layer; `settings`: id, type and zoom range. */
  part: "data" | "settings"
  onLayerIdChange: (index: number, oldId: string, newId: string) => void
  onLayerPreview?(index: number, layer?: LayerSpecification): void
  onLayerChanged: (index: number, layer: LayerSpecification) => void
  onChangeProperty: (
    group: keyof LayerSpecification | null,
    property: string,
    newValue: unknown,
  ) => void
}

const LayerEditorLayer: React.FC<LayerEditorLayerProps> = React.memo(
  ({
    layer,
    layerIndex,
    sources,
    errors,
    part,
    onLayerIdChange,
    onLayerPreview,
    onLayerChanged,
    onChangeProperty,
  }) => {
    let sourceLayerIds: string[] | undefined
    const layerSpec = layer as Exclude<LayerSpecification, BackgroundLayerSpecification>
    if (Object.prototype.hasOwnProperty.call(sources, layerSpec.source)) {
      sourceLayerIds = sources[layerSpec.source].layers
    }

    const geometryTypes = useEditorUiStore(
      (state) => state.geometryTypes[JSON.stringify([layerSpec.source, layerSpec["source-layer"]])],
    )
    const allowedTypes = compatibleLayerTypes(layer, sources[layerSpec.source], geometryTypes)

    if (part === "data") {
      return (
        <div className="flex flex-col gap-3 bg-card p-4">
          {layer.type !== "background" && (
            <FieldSource
              error={errors.source}
              sourceIds={Object.keys(sources).filter((id) =>
                acceptsSource(layer.type, sources[id]),
              )}
              value={layer.source}
              onChange={(v) => {
                const next: Record<string, unknown> = { ...layer, source: v }
                if (!v || !needsSourceLayer(sources[v])) delete next["source-layer"]
                else
                  next["source-layer"] =
                    (sources[v] as SourceSpecification & { layers?: string[] })?.layers?.[0] ?? ""
                onLayerChanged(layerIndex, next as LayerSpecification)
              }}
            />
          )}
          {needsSourceLayer(sources[layerSpec.source]) && (
            <FieldSourceLayer
              error={errors["source-layer"]}
              sourceLayerIds={sourceLayerIds}
              value={
                "source-layer" in layer && typeof layer["source-layer"] === "string"
                  ? layer["source-layer"]
                  : undefined
              }
              onChange={(v) => onChangeProperty(null, "source-layer", v)}
            />
          )}
        </div>
      )
    }

    return (
      <div className="flex flex-col gap-1 border-b border-border bg-card px-4 py-2 [&_[data-slot=input-block-label]]:w-15">
        <FieldId
          value={layer.id}
          wdKey="layer-editor.layer-id"
          error={errors.id}
          onChange={(newId) => onLayerIdChange(layerIndex, layer.id, newId || "")}
        />
        <FieldType
          allowedTypes={allowedTypes}
          disabled={allowedTypes.length < 2}
          error={errors.type}
          value={layer.type}
          onChange={(newType) => {
            if (allowedTypes.includes(newType as LayerSpecification["type"]))
              onLayerChanged(layerIndex, changeType(layer, newType))
          }}
        />
        <LayerZoomRange
          layer={layer}
          errors={errors}
          onChange={(next) => onLayerChanged(layerIndex, next)}
          onPreview={(next) => onLayerPreview?.(layerIndex, next)}
        />
      </div>
    )
  },
)

export default LayerEditorLayer
