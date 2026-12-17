import React, { useMemo } from "react"
import { type LayerSpecification } from "maplibre-gl"
import { comparisonRows, restoreComparisons } from "../../lib/filter-rows"
import FilterOverview from "./FilterOverview"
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
    const filter = "filter" in layer && Array.isArray(layer.filter) ? layer.filter : undefined
    const rows = filter && comparisonRows(filter)
    const metadata = useLayerFieldMetadata(layer)
    const fields = useMemo(() => metadata.map(({ name }) => [name, name]), [metadata])
    const editor = (
      <FilterEditor
        errors={errors}
        filter={rows ?? filter}
        onChange={(f) => onChangeProperty(null, "filter", rows ? restoreComparisons(f) : f)}
      />
    )
    const compound = filter && !rows && ["all", "any", "none"].includes(filter[0])
      && filter.slice(1).some(item => Array.isArray(item) && item.some(Array.isArray))
    return (
      <div className="p-3 bg-card">
        <FilterFieldOptions.Provider value={fields}>
          {compound ? (
            <FilterOverview filter={filter} onChange={next => onChangeProperty(null, "filter", next)}>
              {editor}
            </FilterOverview>
          ) : editor}
        </FilterFieldOptions.Provider>
      </div>
    )
  },
)

export default LayerEditorFilter
