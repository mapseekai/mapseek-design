import React from "react"
import { type LayerSpecification } from "maplibre-gl"
import FieldJson from "../FieldJson"

type LayerEditorJsonProps = {
  layer: LayerSpecification
  layerIndex: number
  onLayerChanged: (index: number, layer: LayerSpecification) => void
}

const LayerEditorJson: React.FC<LayerEditorJsonProps> = React.memo(
  ({ layer, layerIndex, onLayerChanged }) => {
    return (
      <div className="h-full min-h-0 bg-card p-3">
        <FieldJson
          withScroll
          lintType="layer"
          bufferPath={[layer.id]}
          value={layer}
          onChange={(newLayer: LayerSpecification) => {
            onLayerChanged(layerIndex, newLayer)
          }}
        />
      </div>
    )
  },
)

export default LayerEditorJson
