import { useTranslation } from "react-i18next"
import { isPresetColor, type Stroke } from "../lib/style-preset"
import { StyleColorInput } from "../ui/blocks/style-color-input"
import { InputNumber } from "../ui/components/input-number"

export { PresetSwatch } from "./PresetSwatch"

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
