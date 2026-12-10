import React from "react"
import { type LayerSpecification, type BackgroundLayerSpecification } from "maplibre-gl"
import { type SourceSpecification } from "maplibre-gl"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import FieldId from "../FieldId"
import FieldType from "../FieldType"
import FieldSource from "../FieldSource"
import FieldSourceLayer from "../FieldSourceLayer"
import FieldMinZoom from "../FieldMinZoom"
import FieldMaxZoom from "../FieldMaxZoom"
import FieldComment from "../FieldComment"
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
  /** `data`: source and source-layer; `settings`: id, type, zoom range and comment. */
  part: "data" | "settings"
  onLayerIdChange: (index: number, oldId: string, newId: string) => void
  onLayerChanged: (index: number, layer: LayerSpecification) => void
  onChangeProperty: (
    group: keyof LayerSpecification | null,
    property: string,
    newValue: any,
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
    onLayerChanged,
    onChangeProperty,
  }) => {
    let comment = ""
    if (layer.metadata) {
      comment = (layer.metadata as any)["maputnik:comment"] || ""
    }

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
        <div className="bg-card space-y-3 p-4">
          {layer.type !== "background" && (
            <FieldSource
              error={errors.source}
              sourceIds={Object.keys(sources).filter((id) =>
                acceptsSource(layer.type, sources[id]),
              )}
              value={layer.source}
              onChange={(v) => {
                const next = { ...layer, source: v } as any
                if (!v || !needsSourceLayer(sources[v])) delete next["source-layer"]
                else
                  next["source-layer"] =
                    (sources[v] as SourceSpecification & { layers?: string[] })?.layers?.[0] ?? ""
                onLayerChanged(layerIndex, next)
              }}
            />
          )}
          {needsSourceLayer(sources[layerSpec.source]) && (
            <FieldSourceLayer
              error={errors["source-layer"]}
              sourceLayerIds={sourceLayerIds}
              value={(layer as any)["source-layer"]}
              onChange={(v) => onChangeProperty(null, "source-layer", v)}
            />
          )}
        </div>
      )
    }

    return (
      <div className="bg-card space-y-3 p-4">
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
        <FieldMinZoom
          error={errors.minzoom}
          value={layer.minzoom}
          onChange={(v) => onChangeProperty(null, "minzoom", v)}
        />
        <FieldMaxZoom
          error={errors.maxzoom}
          value={layer.maxzoom}
          onChange={(v) => onChangeProperty(null, "maxzoom", v)}
        />
        <FieldComment
          error={errors.comment}
          value={comment}
          onChange={(v) =>
            onChangeProperty("metadata", "maputnik:comment", v === "" ? undefined : v)
          }
        />
      </div>
    )
  },
)

export default LayerEditorLayer
