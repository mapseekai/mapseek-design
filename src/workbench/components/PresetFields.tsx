import { useTranslation } from "react-i18next"
import { isPresetColor, type Stroke } from "../lib/style-preset"
import { InputNumber } from "../ui/blocks/form-inputs"
import { Block } from "../ui/blocks/layout"
import { StyleColorInput } from "../ui/blocks/style-color-input"

export function PresetColor({ label, color, onChange }: {
  label: string
  color: string
  onChange(value: string): void
}) {
  const { t } = useTranslation()
  return (
    <Block wideMode label={label} error={isPresetColor(color) ? undefined : { message: t("Enter a valid color.") }}>
      <StyleColorInput aria-label={label} emptyColor={!color} value={color} onTextChange={onChange} />
    </Block>
  )
}

export function Measure({ label, value, change, min = 0, max, step = 0.5, unit = "px" }: {
  label: string; value: number; change(value: number): void
  min?: number; max?: number; step?: number; unit?: string
}) {
  return (
    <Block wideMode label={label}>
      <InputNumber aria-label={label} min={min} max={max} rangeStep={step} unit={unit} allowRange
        value={value} onChange={next => change(next ?? min)} />
    </Block>
  )
}

export function StrokeFields({ stroke, line, onChange }: {
  stroke: Stroke
  line?: boolean
  onChange(value: Stroke): void
}) {
  const { t } = useTranslation()
  return (
    <>
      <PresetColor label={line ? t("Line color") : t("Border color")} color={stroke.strokeColor}
        onChange={strokeColor => onChange({ ...stroke, strokeColor })} />
      <Measure label={line ? t("Line width") : t("Border width")} value={stroke.strokeWidth}
        change={strokeWidth => onChange({ ...stroke, strokeWidth })} />
    </>
  )
}
