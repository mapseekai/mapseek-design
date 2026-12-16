import React from "react"
import { type LayerSpecification } from "maplibre-gl"
import type { StyleSpecRoot } from "../../../style-spec-types"
import LabelDeduplicationSettings from "../LabelDeduplicationSettings"
import PropertyGroup from "../PropertyGroup"
import { type MappedLayerErrors } from "../../lib/definitions"

type LayerEditorPropertiesProps = {
  layer: LayerSpecification
  groupFields: string[]
  onPreview?(fieldName: string, value?: number): void
  spec: StyleSpecRoot
  errors: MappedLayerErrors
  isCommon?: boolean
  onChangeProperty: (
    group: keyof LayerSpecification | null,
    property: string,
    newValue: unknown,
  ) => void
}

const LayerEditorProperties: React.FC<LayerEditorPropertiesProps> = React.memo(
  ({ layer, groupFields, spec, errors, isCommon, onPreview, onChangeProperty }) => {
    return (
      <div className={isCommon ? undefined : "px-2 py-2"}>
        {layer.type === "symbol" && groupFields.includes("symbol-placement") && (
          <LabelDeduplicationSettings layer={layer} onChange={onChangeProperty} />
        )}
        <PropertyGroup
          errors={errors}
          layer={layer}
          groupFields={groupFields}
          spec={spec}
          isCommon={isCommon}
          onPreview={onPreview}
          onChange={onChangeProperty}
        />
      </div>
    )
  },
)

export default LayerEditorProperties
