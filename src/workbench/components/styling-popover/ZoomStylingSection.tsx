import React, { useState } from "react"
import { IconPlus, IconTrash } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { InputNumber } from "../../ui/blocks/form-inputs/index"
import { Button } from "../../ui/components/button"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import {
  getExpressionDefaultValue,
  type ColorSpaceMode,
  type PropertyStyleModel,
  type ZoomMethod,
} from "../../../style-property-mode"
import { cn } from "../../lib/utils"
import type { StyleFieldSpec } from "../../../style-spec-types"
import InputSelect from "../InputSelect"
import InputSpec from "../InputSpec"

type ZoomModel = Extract<PropertyStyleModel, { mode: "zoom" }>

type ZoomStylingSectionProps = {
  fieldName: string
  fieldSpec: StyleFieldSpec | undefined
  palette?: string[]
  model: ZoomModel
  onChange(next: ZoomModel): void
}

const MAX_ZOOM = 24

function ZoomTrackPreview({
  model,
  fieldSpec,
  currentZoom,
  activeStopIdx,
  onSelectStop,
}: {
  model: ZoomModel
  fieldSpec: StyleFieldSpec | undefined
  currentZoom: number
  activeStopIdx: number | null
  onSelectStop(idx: number): void
}) {
  const pct = (z: number) => `${Math.min(100, Math.max(0, (z / MAX_ZOOM) * 100))}%`
  const points = model.stops

  let track: React.ReactNode
  if (fieldSpec?.type === "color" && points.every((s) => typeof s.value === "string")) {
    const gradient = [
      `${points[0]?.value ?? "var(--foreground)"} 0%`,
      ...points.map((p) => `${p.value} ${pct(p.zoom)}`),
      `${points[points.length - 1]?.value ?? "var(--foreground)"} 100%`,
    ].join(", ")
    track = (
      <div
        className="bg-dynamic h-8 w-full rounded-sm border border-border/70"
        style={{ "--bg-dynamic": `linear-gradient(to right, ${gradient})` } as React.CSSProperties}
      />
    )
  } else if (fieldSpec?.type === "number" && points.every((s) => typeof s.value === "number")) {
    const nums = points.map((p) => p.value as number)
    const min = Math.min(...nums)
    const range = Math.max(...nums) - min || 1
    const coords = points.map((p) => ({
      x: (Math.min(MAX_ZOOM, Math.max(0, p.zoom)) / MAX_ZOOM) * 240,
      y: 28 - (((p.value as number) - min) / range) * 20,
    }))
    const poly = [
      `0,${coords[0]?.y ?? 15}`,
      ...coords.map((c) => `${c.x},${c.y}`),
      `240,${coords[coords.length - 1]?.y ?? 15}`,
    ].join(" ")
    track = (
      <svg
        viewBox="0 0 240 32"
        className="h-10 w-full rounded-md border border-border/70 bg-muted/30"
        preserveAspectRatio="none"
      >
        <polyline
          points={poly}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    )
  } else {
    track = <div className="h-3 w-full rounded-sm border border-border bg-muted/50" />
  }

  return (
    <div
      className="flex flex-col gap-1"
      style={{ "--current-zoom": pct(currentZoom) } as React.CSSProperties}
    >
      <div className="relative">
        {track}
        <span
          aria-hidden="true"
          className="zoom-marker inset-y-0"
        >
          <span className="zoom-marker-tip" />
        </span>
        {points.map((stop, idx) => (
          <button
            key={idx}
            type="button"
            aria-label={`Z${stop.zoom}`} title={`Z${stop.zoom}`}
            onClick={() => onSelectStop(idx)}
            className={cn(
              "left-(--stop-left) bg-(--stop-bg) absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-sm border-2 border-card shadow-sm transition-transform hover:scale-125 focus-visible:outline-ring",
              activeStopIdx === idx && "scale-125 ring-2 ring-primary",
            )}
            style={
              {
                "--stop-left": pct(stop.zoom),
                "--stop-bg":
                  fieldSpec?.type === "color" && typeof stop.value === "string"
                    ? stop.value
                    : "var(--primary)",
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      <div className="relative flex justify-between font-mono text-body-xs tabular-nums text-muted-foreground">
        <span>Z0</span>
        <span className="zoom-marker-label absolute -translate-x-1/2 px-1 font-semibold">
          Z{currentZoom.toFixed(1)}
        </span>
        <span>Z{MAX_ZOOM}</span>
      </div>
    </div>
  )
}

export const ZoomStylingSection: React.FC<ZoomStylingSectionProps> = ({
  fieldName,
  fieldSpec,
  palette,
  model,
  onChange,
}) => {
  const { t } = useTranslation()
  const currentZoom = useEditorUiStore((state) => state.mapView.zoom)
  const [activeStopIdx, setActiveStopIdx] = useState<number | null>(null)
  const interpolated = Boolean(fieldSpec?.expression?.interpolated)

  const methodOptions: [string, string][] = interpolated
    ? [
        ["linear", t("Linear interpolation")],
        ["exponential", t("Exponential interpolation")],
        ["cubic-bezier", t("Cubic bezier")],
        ["step", t("Step interpolation")],
      ]
    : [["step", t("Step interpolation")]]

  const updateStop = (idx: number, patch: Partial<{ zoom: number; value: unknown }>) => {
    const nextStops = model.stops.map((stop, i) => (i === idx ? { ...stop, ...patch } : stop))
    onChange({ ...model, stops: nextStops })
  }

  const addStop = () => {
    const last = model.stops[model.stops.length - 1]
    const nextZoom = Math.min(MAX_ZOOM, (last?.zoom ?? 6) + 2)
    const fallback = last?.value ?? getExpressionDefaultValue(fieldSpec, fieldName)
    onChange({
      ...model,
      stops: [...model.stops, { zoom: nextZoom, value: fallback }],
    })
  }

  const removeStop = (idx: number) => {
    const minStops = model.method === "step" ? 1 : 2
    if (model.stops.length <= minStops) return
    onChange({
      ...model,
      stops: model.stops.filter((_, i) => i !== idx),
    })
  }

  const minStops = model.method === "step" ? 1 : 2

  return (
    <div className="flex flex-col gap-3.5">
      <ZoomTrackPreview
        model={model}
        fieldSpec={fieldSpec}
        currentZoom={currentZoom}
        activeStopIdx={activeStopIdx}
        onSelectStop={setActiveStopIdx}
      />

      <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
        <div className="flex items-center gap-2.5">
          <span className="w-16 shrink-0 text-body-sm text-muted-foreground">
            {t("Change method")}
          </span>
          <div className="min-w-0 flex-1">
            <InputSelect
              aria-label={t("Interpolation")}
              value={model.method}
              options={methodOptions}
              onChange={(next) => onChange({ ...model, method: next as ZoomMethod })}
            />
          </div>
        </div>

        {model.method === "exponential" && (
          <div className="flex items-center gap-2.5">
            <span className="w-16 shrink-0 text-body-sm text-muted-foreground">
              {t("Exponent base")}
            </span>
            <div className="min-w-0 flex-1">
              <InputNumber
                aria-label={t("Exponent base")}
                min={0.01}
                max={10}
                value={model.base}
                onChange={(next) => onChange({ ...model, base: next ?? 1 })}
              />
            </div>
          </div>
        )}

        {fieldSpec?.type === "color" && model.method !== "step" && (
          <div className="flex items-center gap-2.5">
            <span className="w-16 shrink-0 text-body-sm text-muted-foreground">
              {t("Color space")}
            </span>
            <div className="min-w-0 flex-1">
              <InputSelect
                aria-label={t("Color space")}
                value={model.colorSpace}
                options={[
                  ["rgb", "RGB"],
                  ["lab", "Lab"],
                  ["hcl", "HCL"],
                ]}
                onChange={(next) => onChange({ ...model, colorSpace: next as ColorSpaceMode })}
              />
            </div>
          </div>
        )}
      </div>

      {model.method === "cubic-bezier" && (
        <div className="grid grid-cols-4 gap-1.5">
          {["X1", "Y1", "X2", "Y2"].map((label, idx) => (
            <label key={label} className="flex flex-col gap-0.5">
              <span className="block font-mono text-body-xs text-muted-foreground">{label}</span>
              <InputNumber
                aria-label={label}
                value={model.bezier[idx]}
                onChange={(next) => {
                  const bezier = [...model.bezier] as [number, number, number, number]
                  bezier[idx] = next ?? 0
                  onChange({ ...model, bezier })
                }}
              />
            </label>
          ))}
        </div>
      )}

      {model.method === "step" && (
        <div className="flex items-center gap-2 rounded-md border border-border bg-muted/30 p-2">
          <span className="w-20 shrink-0 font-mono text-body-sm text-muted-foreground">
            &lt; Z{model.stops[0]?.zoom ?? 0}
          </span>
          <div className="min-w-0 flex-1">
            <InputSpec
              aria-label={t("Default")}
              fieldName={fieldName}
              fieldSpec={fieldSpec}
              palette={palette}
              value={model.defaultValue ?? model.stops[0]?.value}
              onChange={(_, next) => onChange({ ...model, defaultValue: next })}
            />
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1.5 border-t border-border/60 pt-3">
        <div className="grid-cols-zoom-stop-row grid gap-2 px-1 text-body-sm text-muted-foreground">
          <span>{t("Zoom")}</span>
          <span>{t("Output value")}</span>
          <span />
        </div>
        {model.stops.map((stop, idx) => (
          <div
            key={idx}
            className={cn(
              "grid-cols-zoom-stop-row grid items-center gap-2 rounded-md p-0.5 transition-colors",
              activeStopIdx === idx && "bg-selection-bg/60",
            )}
          >
            <InputNumber
              aria-label={`${t("Zoom")} ${idx + 1}`}
              min={0}
              max={MAX_ZOOM}
              value={stop.zoom}
              onChange={(next) => updateStop(idx, { zoom: next ?? 0 })}
            />
            <div className="min-w-0">
              <InputSpec
                aria-label={`${t("Output value")} ${idx + 1}`}
                fieldName={fieldName}
                fieldSpec={fieldSpec}
                palette={palette}
                value={stop.value}
                onChange={(_, next) => updateStop(idx, { value: next })}
              />
            </div>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              disabled={model.stops.length <= minStops}
              aria-label={t("Remove stop")}
              title={t("Remove stop")}
              onClick={() => removeStop(idx)}
            >
              <IconTrash size={14} stroke={1.75} />
            </Button>
          </div>
        ))}
      </div>

      <Button
        type="button"
        size="sm"
        variant="dashed"
        className="w-full"
        onClick={addStop}
      >
        <IconPlus data-icon="inline-start" stroke={1.75} />
        {t("Add")}
      </Button>
    </div>
  )
}
