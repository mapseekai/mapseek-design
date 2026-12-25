import React from "react"
import {
  InputNumber as BaseInputNumber,
  type InputNumberControls,
} from "../../components/input-number"
import { NumberRangeInput } from "../number-range-input"

export type InputNumberProps = {
  value?: number
  default?: number
  min?: number
  max?: number
  onChange?(value: number | undefined): unknown
  allowRange?: boolean
  rangeStep?: number
  "data-wd-key"?: string
  required?: boolean
  "aria-label"?: string
  centered?: boolean
  className?: string
  controlSize?: "sm" | "default" | "lg"
  density?: "default" | "compact" | "tight"
  adornment?: "start" | "end" | "both"
  unit?: React.ReactNode
  controls?: InputNumberControls
}

/**
 * Numeric input backed by Mapseek UI's standard InputNumber (with idle unit
 * display, focus steppers, and optional inline range slider).
 */
export const InputNumber: React.FC<InputNumberProps> = ({
  value: propsValue,
  default: defaultValue,
  min,
  max,
  onChange,
  allowRange,
  rangeStep,
  "data-wd-key": dataWdKey,
  required,
  "aria-label": ariaLabel,
  centered,
  className,
  controlSize = "sm",
  unit,
  controls,
}) => {
  const effectiveStep =
    rangeStep ?? (min !== undefined && max !== undefined && max - min <= 2 ? 0.05 : 1)
  const isRangeMode = min !== undefined && max !== undefined && allowRange

  if (isRangeMode) {
    return (
      <NumberRangeInput
        aria-label={ariaLabel}
        className={className}
        controlSize={controlSize}
        data-wd-key={dataWdKey}
        defaultValue={defaultValue}
        max={max}
        min={min}
        required={required}
        step={effectiveStep}
        unit={unit}
        value={propsValue}
        onChange={onChange}
      />
    )
  }

  const isInRange = (num: number) =>
    (min === undefined || num >= min) && (max === undefined || num <= max)

  const handleValueChange = (next: number | null) => {
    const resolved = next === null ? undefined : next
    if (resolved === propsValue) return
    if (resolved === undefined || isInRange(resolved)) {
      onChange?.(resolved)
    }
  }

  return (
    <BaseInputNumber
      aria-label={ariaLabel}
      allowOutOfRange
      centered={centered}
      className={className}
      controlSize={controlSize}
      controls={controls ?? (centered ? "none" : "auto")}
      data-wd-key={dataWdKey}
      max={max}
      min={min}
      placeholder={defaultValue?.toString()}
      required={required}
      step={effectiveStep}
      unit={unit}
      value={propsValue ?? null}
      onValueChange={handleValueChange}
    />
  )
}
