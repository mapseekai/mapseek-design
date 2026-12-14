import React, { useMemo } from "react"
import { type LayerSpecification } from "maplibre-gl"
import FilterEditor from "../FilterEditor"
import { FilterFieldOptions } from "../SingleFilterEditor"
import { useLayerFieldMetadata } from "../../hooks/use-layer-field-metadata"
import { type MappedLayerErrors } from "../../lib/definitions"

type LayerEditorFilterProps = {
  layer: LayerSpecification
  errors: MappedLayerErrors
  onChangeProperty: (
    group: keyof LayerSpecification | null,
    property: string,
    newValue: unknown,
  ) => void
}

const LayerEditorFilter: React.FC<LayerEditorFilterProps> = React.memo(
  ({ layer, errors, onChangeProperty }) => {
    const metadata = useLayerFieldMetadata(layer)
    const fields = useMemo(() => metadata.map(({ name }) => [name, name]), [metadata])
    return (
      <div className="p-3 bg-card">
        <FilterFieldOptions.Provider value={fields}>
          <FilterEditor
            errors={errors}
            filter={"filter" in layer && Array.isArray(layer.filter) ? layer.filter : undefined}
            onChange={(f) => onChangeProperty(null, "filter", f)}
          />
        </FilterFieldOptions.Provider>
      </div>
    )
  },
)

export default LayerEditorFilter
