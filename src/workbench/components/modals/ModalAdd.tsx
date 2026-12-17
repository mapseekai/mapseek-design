import React, { useState } from "react"
import { useTranslation } from "react-i18next"
import type { LayerSpecification, SourceSpecification } from "maplibre-gl"
import { StyleEditorModalAlert } from "../../ui/blocks/style-editor-modal/index"
import { Button } from "../../ui/components/button"
import { Dialog, DialogBody, DialogContent, DialogFooter } from "../../ui/components/dialog"

import FieldType from "../FieldType"
import FieldId from "../FieldId"
import FieldSource from "../FieldSource"
import FieldSourceLayer from "../FieldSourceLayer"
import { acceptsSource, needsSourceLayer } from "../../lib/source-compatibility"

export type ModalAddProps = {
  layers: LayerSpecification[]
  onLayersChange(layers: LayerSpecification[]): void
  isOpen: boolean
  onOpenToggle(): void
  // A dict of source id's and the available source layers
  sources: Record<string, SourceSpecification & { layers: string[] }>
}

const ModalAdd: React.FC<ModalAddProps> = ({
  layers,
  onLayersChange,
  isOpen,
  onOpenToggle,
  sources,
}) => {
  const { t } = useTranslation()

  const [id, setId] = useState("")
  const [type, setType] = useState<LayerSpecification["type"]>("fill")
  const [selectedSource, setSelectedSource] = useState<string>()
  const [selectedLayer, setSelectedLayer] = useState<string>()
  const availableSources = Object.keys(sources).filter(id => acceptsSource(type, sources[id]))
  const sourceId = selectedSource && availableSources.includes(selectedSource)
    ? selectedSource : availableSources[0]
  const sourceLayer = sourceId
    ? (sourceId === selectedSource ? selectedLayer : undefined) ?? sources[sourceId]?.layers?.[0]
    : undefined
  const [error, setError] = useState<string | null>(null)
  const [prevOpen, setPrevOpen] = useState(isOpen)

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen)
    if (isOpen) {
      setId("")
      setError(null)
    }
  }

  const addLayer = () => {
    if (
      !id.trim() ||
      (type !== "background" &&
        (!sourceId ||
          !acceptsSource(type, sources[sourceId]) ||
          (needsSourceLayer(sources[sourceId]) && !sourceLayer?.trim())))
    ) {
      setError(t("Choose a compatible source and enter the required source layer."))
      return
    }
    if (layers.some((l) => l.id === id)) {
      setError(t("Layer ID already exists"))
      return
    }

    const layer: Record<string, unknown> = {
      id,
      type,
    }

    if (type === "symbol") {
      layer.layout = { "symbol-placement": "point", "text-anchor": "center" }
    }

    if (type !== "background") {
      layer.source = sourceId
      if (needsSourceLayer(sourceId ? sources[sourceId] : undefined) && sourceLayer) {
        layer["source-layer"] = sourceLayer
      }
    }

    const changedLayers = [...layers, layer as unknown as LayerSpecification]
    setId("")
    setError(null)
    onLayersChange(changedLayers)
    onOpenToggle()
  }

  const availableLayers = sourceId ? sources[sourceId]?.layers || [] : []

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onOpenToggle()
      }}
    >
      <DialogContent title={t("Add Layer")} width="28rem" data-wd-key="modal:add-layer">
        <DialogBody>
          {error && (
            <StyleEditorModalAlert onDismiss={() => setError(null)}>{error}</StyleEditorModalAlert>
          )}
          <div className="flex flex-col gap-4">
            <FieldId
              live
              wideMode
              value={id}
              wdKey="add-layer.layer-id"
              onChange={(v: string) => {
                setId(v)
                setError(null)
              }}
            />
            <FieldType
              wideMode
              value={type}
              wdKey="add-layer.layer-type"
              onChange={(v: LayerSpecification["type"]) => setType(v)}
            />
            {type !== "background" && (
              <FieldSource
                wideMode
                sourceIds={availableSources}
                wdKey="add-layer.layer-source-block"
                value={sourceId}
                onChange={(v: string) => { setSelectedSource(v); setSelectedLayer(undefined) }}
              />
            )}
            {type !== "background" &&
              needsSourceLayer(sourceId ? sources[sourceId] : undefined) && (
                <FieldSourceLayer
                  wideMode
                  sourceLayerIds={availableLayers}
                  value={sourceLayer}
                  onChange={(v: string) => { setSelectedSource(sourceId); setSelectedLayer(v) }}
                />
              )}
            {type !== "background" &&
              needsSourceLayer(sourceId ? sources[sourceId] : undefined) && (
                <p className="text-body-sm text-muted-foreground">
                  {t("Choose a source layer, or enter its exact name from the vector tiles.")}
                </p>
              )}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onOpenToggle}>
            {t("Cancel")}
          </Button>
          <Button
            onClick={addLayer}
            data-wd-key="add-layer"
            disabled={
              !id.trim() ||
              (type !== "background" &&
                (!sourceId ||
                  !acceptsSource(type, sources[sourceId]) ||
                  (needsSourceLayer(sources[sourceId]) && !sourceLayer?.trim())))
            }
          >
            {t("Add Layer")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default ModalAdd
