import React from "react"
import { IconPlus, IconTrash } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { InputNumber } from "../../ui/blocks/form-inputs/index"
import { Button } from "../../ui/components/button"
import { type ColorSpaceMode, type PropertyStyleModel } from "../../../index"
import InputColor from "../InputColor"
import InputSelect from "../InputSelect"

type LineGradientModel = Extract<PropertyStyleModel, { mode: "line_gradient" }>

type LineGradientStylingSectionProps = {
  palette?: string[]
  model: LineGradientModel
  onChange(next: LineGradientModel): void
}

export const LineGradientStylingSection: React.FC<LineGradientStylingSectionProps> = ({
  palette,
  model,
  onChange,
}) => {
  const { t } = useTranslation()
  const gradientCss = model.stops
    .map((s) => `${s.color} ${Math.round(s.progress * 100)}%`)
    .join(", ")

  return (
    <div className="flex flex-col gap-3">
      <div
        className="bg-dynamic h-4 w-full rounded-sm border border-border"
        style={
          { "--bg-dynamic": `linear-gradient(to right, ${gradientCss})` } as React.CSSProperties
        }
      />

      <div className="flex flex-col gap-1">
        <span className="block text-body-sm text-muted-foreground">{t("Color space")}</span>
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

      <div className="flex flex-col gap-1.5">
        <div className="grid-cols-stop-row grid gap-2 px-1 text-body-sm text-muted-foreground">
          <span>{t("Progress")}</span>
          <span>{t("Color")}</span>
          <span />
        </div>
        {model.stops.map((stop, idx) => (
          <div key={idx} className="grid-cols-stop-row grid items-center gap-2">
            <InputNumber
              aria-label={`${t("Progress")} ${idx + 1}`}
              min={0}
              max={1}
              rangeStep={0.05}
              value={stop.progress}
              onChange={(next) => {
                const stops = model.stops.map((item, i) =>
                  i === idx ? { ...item, progress: next ?? 0 } : item,
                )
                onChange({ ...model, stops })
              }}
            />
            <InputColor
              aria-label={`${t("Color")} ${idx + 1}`}
              value={stop.color}
              palette={palette}
              onChange={(next: string | undefined) => {
                const stops = model.stops.map((item, i) =>
                  i === idx ? { ...item, color: next ?? "#000000" } : item,
                )
                onChange({ ...model, stops })
              }}
            />
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              disabled={model.stops.length <= 2}
              aria-label={t("Remove stop")}
              onClick={() =>
                onChange({
                  ...model,
                  stops: model.stops.filter((_, i) => i !== idx),
                })
              }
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
        onClick={() => {
          const last = model.stops[model.stops.length - 1]
          onChange({
            ...model,
            stops: [
              ...model.stops,
              {
                progress: Math.min(1, Math.round(((last?.progress ?? 0.5) + 0.2) * 100) / 100),
                color: last?.color ?? "#2563eb",
              },
            ],
          })
        }}
      >
        <IconPlus data-icon="inline-start" stroke={1.75} />
        {t("Add")}
      </Button>
    </div>
  )
}
