import React, { useMemo } from "react"
import { type LayerSpecification } from "maplibre-gl"
import FilterBuilder from "../FilterBuilder"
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
    const filter = "filter" in layer ? layer.filter : undefined
    const metadata = useLayerFieldMetadata(layer)
    const fields = useMemo(() => metadata.map(({ name }) => [name, name]), [metadata])
    return (
      <div className="p-3 bg-card">
        <FilterFieldOptions.Provider value={fields}>
          <FilterBuilder value={filter} errors={errors} onClear={() => onChangeProperty(null, "filter", undefined)} onChange={next => onChangeProperty(null, "filter", next)} />
        </FilterFieldOptions.Provider>
      </div>
    )
  },
)

export default LayerEditorFilter
