import React, { useMemo } from "react"
import { createPropertyExpression } from "@maplibre/maplibre-gl-style-spec"
import { IconAdjustments, IconBraces, IconGitBranch, IconTimeline } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import {
  parsePropertyStyle,
  serializePropertyStyle,
  type PropertyStyleModel,
} from "../../../style-property-mode"
import type { StyleFieldSpec } from "../../../style-spec-types"
import { cn } from "../../lib/utils"

type PropertyModeSummaryProps = {
  fieldName: string
  fieldSpec: StyleFieldSpec | undefined
  value: unknown
  hasTransition?: boolean
  active?: boolean
  onClick(): void
}

type ZoomStyleModel = Extract<PropertyStyleModel, { mode: "zoom" }>

type CompiledCameraExpression = {
  evaluate: (context: { zoom: number }, feature: { type: string; properties: Record<string, unknown> }) => unknown
}

const MAX_ZOOM = 24

function compileCameraExpression(
  model: ZoomStyleModel,
  fieldSpec: StyleFieldSpec | undefined,
): CompiledCameraExpression | null {
  const expr = serializePropertyStyle(model, fieldSpec)
  if (!Array.isArray(expr)) return null
  try {
    const compiled = createPropertyExpression(
      expr,
      "property",
      fieldSpec as Parameters<typeof createPropertyExpression>[2],
    )
    if (compiled.result !== "success" || compiled.value.kind !== "camera") return null
    return compiled.value as CompiledCameraExpression
  } catch {
    return null
  }
}

function evaluateCompiledAtZoom(
  compiled: CompiledCameraExpression | null,
  fieldSpec: StyleFieldSpec | undefined,
  zoom: number,
): string | number | null {
  if (!compiled) return null
  try {
    const out = compiled.evaluate(
      { zoom },
      { type: "LineString", properties: {} },
    )
    if (out === undefined || out === null) return null
    if (fieldSpec?.type === "color" && typeof out?.toString === "function") {
      return out.toString()
    }
    if (typeof out === "number") {
      return Number(out.toFixed(2))
    }
    if (typeof out === "string") return out
  } catch {
    return null
  }
  return null
}

function ZoomColorSummary({ model }: { model: ZoomStyleModel }) {
  const currentZoom = useEditorUiStore((state) => state.mapView.zoom)
  const zoomPercent = `${Math.min(100, Math.max(0, (currentZoom / MAX_ZOOM) * 100))}%`
  const gradient = [
    `${model.stops[0].value} 0%`,
    ...model.stops.map(
      (stop) =>
        `${stop.value} ${Math.min(100, Math.max(0, (stop.zoom / MAX_ZOOM) * 100))}%`,
    ),
    `${model.stops[model.stops.length - 1].value} 100%`,
  ].join(", ")

  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <span
        className="bg-dynamic relative h-3.5 min-w-0 flex-1 border border-border/70"
        style={{ "--bg-dynamic": `linear-gradient(to right, ${gradient})` } as React.CSSProperties}
      >
        <span
          className="left-(--marker-left) absolute inset-y-0 w-0.5 bg-foreground/80"
          style={{ "--marker-left": zoomPercent } as React.CSSProperties}
        />
      </span>
      <span className="shrink-0 font-mono text-body-xs tabular-nums text-muted-foreground">
        Z{model.stops[0].zoom}–{model.stops[model.stops.length - 1].zoom}
      </span>
    </span>
  )
}

function ZoomNumberSummary({
  model,
  fieldSpec,
}: {
  model: ZoomStyleModel
  fieldSpec: StyleFieldSpec | undefined
}) {
  const currentZoom = useEditorUiStore((state) => state.mapView.zoom)
  const compiled = useMemo(
    () => compileCameraExpression(model, fieldSpec),
    [model, fieldSpec],
  )
  const currentEvaluated = evaluateCompiledAtZoom(compiled, fieldSpec, currentZoom)
  const nums = model.stops.map((s) => s.value as number)
  const min = Math.min(...nums)
  const range = Math.max(...nums) - min || 1
  const points = model.stops.map((s) => ({
    x: Math.min(100, Math.max(0, (s.zoom / MAX_ZOOM) * 100)),
    y: 16 - (((s.value as number) - min) / range) * 12,
  }))
  const polyline = [
    `0,${points[0].y}`,
    ...points.map((p) => `${p.x},${p.y}`),
    `100,${points[points.length - 1].y}`,
  ].join(" ")

  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <svg
        viewBox="0 0 100 18"
        className="h-4 min-w-0 flex-1 overflow-visible"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <polyline
          points={polyline}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={(currentZoom / MAX_ZOOM) * 100}
          y1="0"
          x2={(currentZoom / MAX_ZOOM) * 100}
          y2="18"
          stroke="currentColor"
          strokeOpacity="0.35"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="shrink-0 font-mono text-body-xs tabular-nums text-foreground">
        {currentEvaluated !== null
          ? `${currentEvaluated}${fieldSpec?.units === "pixels" ? "px" : ""}`
          : `${model.stops.length}`}
      </span>
    </span>
  )
}

function formatStaticChip(val: unknown): string {
  if (Array.isArray(val)) return `[${val.join(",")}]`
  if (val === undefined) return ""
  return String(val)
}

export const PropertyModeSummary: React.FC<PropertyModeSummaryProps> = ({
  fieldName,
  fieldSpec,
  value,
  hasTransition,
  active,
  onClick,
}) => {
  const { t } = useTranslation()
  const model: PropertyStyleModel = useMemo(
    () => parsePropertyStyle(value, fieldSpec, fieldName),
    [value, fieldSpec, fieldName],
  )

  let content: React.ReactNode

  if (model.mode === "zoom") {
    if (
      model.stops.length > 0 &&
      fieldSpec?.type === "color" &&
      model.stops.every((s) => typeof s.value === "string")
    ) {
      content = <ZoomColorSummary model={model} />
    } else if (
      model.stops.length > 0 &&
      fieldSpec?.type === "number" &&
      model.stops.every((s) => typeof s.value === "number")
    ) {
      content = <ZoomNumberSummary model={model} fieldSpec={fieldSpec} />
    } else {
      content = (
        <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate">
          <IconTimeline size={13} stroke={1.75} className="shrink-0 text-primary" />
          <span className="truncate">
            {t("Zoom range")} · {model.stops.length}
          </span>
        </span>
      )
    }
  } else if (model.mode === "property") {
    const colorDots =
      fieldSpec?.type === "color" && model.strategy === "match"
        ? model.categories
            .slice(0, 4)
            .map((row) => row.value)
            .filter((v): v is string => typeof v === "string")
        : []
    const detailText =
      model.strategy === "case"
        ? `${t("Conditional")} · ${model.cases.length}`
        : model.strategy === "identity"
          ? `${t("Field")}: ${model.property || "?"}`
          : model.strategy === "match"
            ? `${model.property || "?"} · ${model.categories.length}`
            : `${model.property || "?"} · ${model.stops.length}`

    content = (
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        {colorDots.length > 0 ? (
          <span className="flex shrink-0 items-center gap-0.5">
            {colorDots.map((c, idx) => (
              <span
                key={idx}
                className="bg-(--swatch-bg) size-2.5 border border-border/60"
                style={{ "--swatch-bg": c } as React.CSSProperties}
              />
            ))}
          </span>
        ) : (
          <IconGitBranch size={13} stroke={1.75} className="shrink-0 text-primary" />
        )}
        <span className="min-w-0 flex-1 truncate">{detailText}</span>
      </span>
    )
  } else if (model.mode === "zoom_property") {
    const firstColor =
      fieldSpec?.type === "color" && model.variant === "numeric_grid"
        ? String(model.gridValues[0]?.[0] ?? "var(--warning)")
        : null
    const lastColor =
      fieldSpec?.type === "color" && model.variant === "numeric_grid"
        ? String(
            model.gridValues[model.gridValues.length - 1]?.[model.propertyStops.length - 1] ??
              "var(--primary)",
          )
        : null
    content = (
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        {firstColor && lastColor ? (
          <span
            className="bg-dynamic size-3.5 shrink-0 border border-border/60"
            style={
              { "--bg-dynamic": `linear-gradient(135deg, ${firstColor}, ${lastColor})` } as React.CSSProperties
            }
          />
        ) : (
          <IconAdjustments size={13} stroke={1.75} className="shrink-0 text-primary" />
        )}
        <span className="min-w-0 flex-1 truncate">
          {model.variant === "numeric_grid" || model.variant === "matrix"
            ? `${t("Zoom")} × ${model.property || "?"} · ${model.zoomLevels.length}`
            : `${t("Zoom × Property")} · ${model.perZoomStops.length}`}
        </span>
      </span>
    )
  } else if (model.mode === "line_gradient") {
    const gradient = model.stops
      .map((s) => `${s.color} ${Math.round(s.progress * 100)}%`)
      .join(", ")
    content = (
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span
          className="bg-dynamic h-3.5 min-w-0 flex-1 border border-border/70"
          style={{ "--bg-dynamic": `linear-gradient(to right, ${gradient})` } as React.CSSProperties}
        />
        <span className="shrink-0 font-mono text-body-xs text-muted-foreground">
          {model.stops.length}
        </span>
      </span>
    )
  } else if (model.mode === "expression") {
    const op = Array.isArray(model.raw) ? String(model.raw[0]) : formatStaticChip(model.raw)
    content = (
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <IconBraces size={13} stroke={1.75} className="shrink-0 text-primary" />
        <span className="min-w-0 flex-1 truncate font-mono text-body-xs">
          {t("Expression")} · {op}
        </span>
      </span>
    )
  } else {
    content = <span className="truncate">{formatStaticChip(model.value)}</span>
  }

  return (
    <button
      type="button"
      onClick={onClick}
      data-wd-key={`styling-summary:${fieldName}`}
      aria-expanded={active}
      className={cn(
        "flex h-7 w-full min-w-0 cursor-pointer items-center gap-2 border px-2 text-left text-body-sm transition-colors",
        "focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
        active
          ? "border-primary/60 bg-selection-bg/60 text-foreground"
          : "border-input bg-muted/25 text-foreground hover:border-border-strong hover:bg-muted/50",
      )}
    >
      {content}
      {hasTransition && (
        <span
          title={t("Transition configured")}
          className="size-1.5 shrink-0 bg-primary"
        />
      )}
    </button>
  )
}
