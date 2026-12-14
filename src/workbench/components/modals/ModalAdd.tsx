import React, { useState, useEffect, useCallback } from "react"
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
  const [sourceId, setSourceId] = useState<string | undefined>(() => {
    const ids = Object.keys(sources)
    return ids.length > 0 ? ids[0] : undefined
  })
  const [sourceLayer, setSourceLayer] = useState<string | undefined>(() => {
    const ids = Object.keys(sources)
    if (ids.length > 0) {
      const firstSourceLayers = sources[ids[0]].layers || []
      return firstSourceLayers.length > 0 ? firstSourceLayers[0] : undefined
    }
    return undefined
  })
  const [error, setError] = useState<string | null>(null)
  const [prevOpen, setPrevOpen] = useState(isOpen)

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen)
    if (isOpen) {
      setId("")
      setError(null)
    }
  }

  const getSourcesForType = useCallback(
    (layerType: LayerSpecification["type"]) => {
      return Object.keys(sources).filter((id) => acceptsSource(layerType, sources[id]))
    },
    [sources],
  )

  // Sync source when type changes
  useEffect(() => {
    const availableSources = getSourcesForType(type)
    if (sourceId && !availableSources.includes(sourceId)) {
      setSourceId(undefined)
      setSourceLayer(undefined)
    } else if (!sourceId && availableSources.length > 0) {
      setSourceId(availableSources[0])
    }
  }, [type, getSourcesForType, sourceId])

  const firstSourceLayer = sourceId ? sources[sourceId]?.layers?.[0] : undefined
  useEffect(() => {
    setSourceLayer(undefined)
  }, [sourceId])

  useEffect(() => {
    setSourceLayer((current) => current || firstSourceLayer)
  }, [sourceId, firstSourceLayer])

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

  const availableSources = getSourcesForType(type)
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
                onChange={(v: string) => setSourceId(v)}
              />
            )}
            {type !== "background" &&
              needsSourceLayer(sourceId ? sources[sourceId] : undefined) && (
                <FieldSourceLayer
                  wideMode
                  sourceLayerIds={availableLayers}
                  value={sourceLayer}
                  onChange={(v: string) => setSourceLayer(v)}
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
