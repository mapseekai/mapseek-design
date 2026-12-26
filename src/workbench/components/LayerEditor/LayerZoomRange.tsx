import { useEffect, useEffectEvent, useId, useRef } from "react"
import { useTranslation } from "react-i18next"
import type { LayerSpecification } from "maplibre-gl"
import { useSliderDraft } from "../../hooks/use-slider-draft"
import type { MappedLayerErrors } from "../../lib/definitions"
import { changeProperty } from "../../lib/layer"
import { isLayerHidden } from "../../lib/layer-visibility"
import { useEditorUiApi, useEditorUiStore } from "../../lib/store/editor-ui-store"
import { InputNumber } from "../../ui/blocks/form-inputs"
import { Slider } from "../../ui/components/slider"
import { Tooltip } from "../../ui/components/tooltip"

const MAX_ZOOM = 24

function CurrentZoomMarker() {
  const zoom = useEditorUiStore((state) => state.mapView.zoom)
  const position = Math.max(0, Math.min(100, (zoom / MAX_ZOOM) * 100))
  return (
    <span
      aria-hidden="true"
      className="zoom-marker top-1/2 h-3 -translate-y-1/2"
      style={{ "--current-zoom": `${position}%` } as React.CSSProperties}
    />
  )
}

interface LayerZoomRangeProps {
  layer: LayerSpecification
  errors: MappedLayerErrors
  onChange(layer: LayerSpecification): void
  onPreview(layer?: LayerSpecification): void
}

export function LayerZoomRange({ layer, errors, onChange, onPreview }: LayerZoomRangeProps) {
  const { t } = useTranslation()
  const uiStore = useEditorUiApi()
  const labelId = useId()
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
  // The controls track every step. Only send a preview when the layer
  // actually enters or leaves the current view.
  const previewed = useRef<readonly number[] | undefined>(undefined)
  function preview(range?: readonly number[]) {
    const zoom = uiStore.getState().mapView.zoom
    const visible = ([low, high]: readonly number[]) => low <= zoom && zoom < high
    const original = [min, max]
    if (!range || isLayerHidden(layer.layout?.visibility) || visible(range) === visible(original)) {
      if (previewed.current) onPreview()
      previewed.current = undefined
    } else if (!previewed.current || visible(previewed.current) !== visible(range)) {
      previewed.current = range
      onPreview(update(range))
    }
  }
  const slider = useSliderDraft<readonly number[]>(preview, commit)
  const dragging = slider.draft !== undefined
  const syncPreview = useEffectEvent(() => preview(slider.draft))
  useEffect(() => {
    if (!dragging) return
    return uiStore.subscribe((state, previous) => {
      if (state.mapView.zoom !== previous.mapView.zoom) syncPreview()
    })
  }, [dragging, uiStore])
  const values = slider.draft ?? [min, max]
  return (
    <div className="py-1">
      <div className="flex items-center gap-2">
        <Tooltip content={t("Visibility zoom")}>
          <span id={labelId} aria-label={t("Visibility zoom")} className="w-15 shrink-0 text-body-md text-muted-foreground">
            {t("Zoom")}
          </span>
        </Tooltip>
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
              getAriaLabel={(index) => (index === 0 ? t("Min Zoom") : t("Max Zoom"))}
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
          <CurrentZoomMarker />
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
