import { useId } from "react"
import { useTranslation } from "react-i18next"
import type { LayerSpecification } from "maplibre-gl"
import { useSliderDraft } from "../../hooks/use-slider-draft"
import type { MappedLayerErrors } from "../../lib/definitions"
import { changeProperty } from "../../lib/layer"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import { InputNumber } from "../../ui/blocks/form-inputs"
import { Slider } from "../../ui/components/slider"

const MAX_ZOOM = 24

interface LayerZoomRangeProps {
  layer: LayerSpecification
  errors: MappedLayerErrors
  onChange(layer: LayerSpecification): void
  onPreview(layer?: LayerSpecification): void
}

export function LayerZoomRange({ layer, errors, onChange, onPreview }: LayerZoomRangeProps) {
  const { t } = useTranslation()
  const labelId = useId()
  const zoom = useEditorUiStore((state) => state.mapView.zoom)
  const min = layer.minzoom ?? 0
  const max = layer.maxzoom ?? MAX_ZOOM
  function update([low, high]: readonly number[]) {
    let next = layer
    if (low !== min) next = changeProperty(next, null, "minzoom", low === 0 ? undefined : low)
    if (high !== max) next = changeProperty(next, null, "maxzoom", high === MAX_ZOOM ? undefined : high)
    return next
  }
  function commit(range: readonly number[]) {
    const next = update(range)
    if (next !== layer) onChange(next)
  }
  const slider = useSliderDraft<readonly number[]>((range) => onPreview(range && update(range)), commit)
  const values = slider.draft ?? [min, max]
  return (
    <div className="py-1">
      <div className="flex items-center gap-2">
        <span id={labelId} aria-label={t("Visibility zoom")} title={t("Visibility zoom")} className="w-15 shrink-0 text-body-md text-muted-foreground">
          {t("Zoom")}
        </span>
        <InputNumber
          aria-label={t("Min Zoom")}
          data-wd-key="min-zoom.input"
          centered className="w-10 shrink-0"
          min={0}
          max={Math.min(max, MAX_ZOOM)}
          value={values[0]}
          onChange={(value) => commit([value ?? 0, max])}
        />
        <div className="relative mx-1.5 min-w-0 flex-1">
          {min >= 0 && min <= max && max <= MAX_ZOOM && (
            <Slider
              aria-labelledby={labelId}
              thumbAlignment="center"
              min={0}
              max={MAX_ZOOM}
              step={0.1}
              value={values}
              onValueChange={(next) => {
                if (typeof next !== "number") slider.onValueChange(next)
              }}
              onValueCommitted={(next, details) => {
                if (typeof next !== "number") slider.onValueCommitted(next, details)
              }}
            />
          )}
          <span
            aria-hidden="true"
            className="zoom-marker top-1/2 h-3 -translate-y-1/2"
            style={{ "--current-zoom": `${Math.max(0, Math.min(100, (zoom / MAX_ZOOM) * 100))}%` } as React.CSSProperties}
          />
        </div>
        <InputNumber
          aria-label={t("Max Zoom")}
          data-wd-key="max-zoom.input"
          centered className="w-10 shrink-0"
          min={Math.max(0, min)}
          max={MAX_ZOOM}
          value={values[1]}
          onChange={(value) => commit([min, value ?? MAX_ZOOM])}
        />
      </div>
      {[errors.minzoom, errors.maxzoom].map((error, index) => error && (
        <p key={index} role="alert" className="text-body-sm text-destructive">{error.message}</p>
      ))}
    </div>
  )
}
