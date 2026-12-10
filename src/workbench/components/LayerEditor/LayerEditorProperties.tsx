import React from "react"
import { type LayerSpecification } from "maplibre-gl"
import LabelDeduplicationSettings from "../LabelDeduplicationSettings"
import PropertyGroup from "../PropertyGroup"
import { type MappedLayerErrors } from "../../lib/definitions"

type LayerEditorPropertiesProps = {
  layer: LayerSpecification
  groupFields: string[]
  spec: any
  errors: MappedLayerErrors
  palette?: string[]
  onChangeProperty: (
    group: keyof LayerSpecification | null,
    property: string,
    newValue: any,
  ) => void
}

const LayerEditorProperties: React.FC<LayerEditorPropertiesProps> = React.memo(
  ({ layer, groupFields, spec, errors, palette, onChangeProperty }) => {
    return (
      <div className="bg-card px-3 py-2.5">
        {layer.type === "symbol" && groupFields.includes("symbol-placement") && (
          <LabelDeduplicationSettings layer={layer} onChange={onChangeProperty} />
        )}
        <PropertyGroup
          errors={errors}
          layer={layer}
          groupFields={groupFields}
          spec={spec}
          palette={palette}
          onChange={onChangeProperty}
        />
      </div>
    )
  },
)

export default LayerEditorProperties
