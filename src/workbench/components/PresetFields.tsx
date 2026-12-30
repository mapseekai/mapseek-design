import { useTranslation } from "react-i18next"
import { isPresetColor, type StylePreset } from "../lib/style-library"
import { StyleColorInput } from "../ui/blocks/style-color-input"
import { InputNumber } from "../ui/components/input-number"

type Stroke = Pick<StylePreset, "strokeColor" | "strokeWidth">

export function PresetSwatch({ preset, type = preset.type ?? "fill" }: {
  preset: Stroke & { fillColor?: string; type?: "line" | "fill" }
  type?: "fill" | "circle" | "line"
}) {
  const width = Math.min(preset.strokeWidth, 8)
  return (
    <svg aria-hidden="true" viewBox="0 0 32 28" className="size-7 shrink-0" strokeLinejoin="round"
      fill={preset.fillColor} stroke={preset.strokeColor} strokeWidth={width}>
      {type === "circle" ? <circle cx="16" cy="14" r="10" />
        : type === "line" ? <path fill="none" d="M1 22 11 10 20 16 31 5" />
        : <path d="M5 10 18 4 28 9 26 22 10 24 4 19Z" />}
    </svg>
  )
}

export function PresetColor({ label, color, onChange }: {
  label: string
  color: string
  onChange(value: string): void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-body-sm-medium">{label}</span>
      <StyleColorInput aria-label={label} emptyColor={!color} value={color} onTextChange={onChange} />
      {!isPresetColor(color) && <span role="alert" className="text-body-sm text-destructive">{t("Enter a valid color.")}</span>}
    </div>
  )
}

export function StrokeFields({ stroke, line, onChange }: {
  stroke: Stroke
  line?: boolean
  onChange(value: Stroke): void
}) {
  const { t } = useTranslation()
  const widthLabel = line ? t("Line width") : t("Border width")
  return (
    <>
      <PresetColor label={line ? t("Line color") : t("Border color")} color={stroke.strokeColor}
        onChange={strokeColor => onChange({ ...stroke, strokeColor })} />
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="text-body-sm-medium">{widthLabel}</span>
        <InputNumber controlSize="sm" min={0} step={0.5} unit="px" aria-label={widthLabel}
          value={stroke.strokeWidth} onValueChange={width => onChange({ ...stroke, strokeWidth: width ?? 0 })} />
      </div>
    </>
  )
}
