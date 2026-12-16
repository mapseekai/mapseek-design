import React, { useState, useCallback } from "react"
import { Input } from "../../components/input"
import { cn } from "../../lib/utils"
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
}

/**
 * Numeric input with commit-on-blur validation and an optional inline range
 * slider (when both `min` and `max` are set and `allowRange`). Domain-free.
 * See BLOCKS-EXTRACTION.md § form-inputs.
 */
export const InputNumber: React.FC<InputNumberProps> = ({
  value: propsValue,
  default: defaultValue,
  min,
  max,
  onChange,
  allowRange,
  rangeStep = 1,
  "data-wd-key": dataWdKey,
  required,
  "aria-label": ariaLabel,
  centered,
  className,
  controlSize = "sm",
  density = "default",
  adornment,
}) => {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(propsValue)
  const [dirtyValue, setDirtyValue] = useState<number | string | undefined>(propsValue)

  const [prevProps, setPrevProps] = useState(propsValue)
  const [prevEditing, setPrevEditing] = useState(editing)

  // Adjust-during-render sync, equivalent to useEffect([propsValue, editing]).
  if (propsValue !== prevProps || editing !== prevEditing) {
    setPrevProps(propsValue)
    setPrevEditing(editing)
    if (!editing) {
      setValue(propsValue)
      setDirtyValue(propsValue)
    }
  }

  const isValid = useCallback(
    (v: number | string | undefined) => {
      if (v === undefined || v === "") return true
      const num = Number(v)
      if (Number.isNaN(num)) return false
      if (min !== undefined && num < min) return false
      if (max !== undefined && num > max) return false
      return true
    },
    [min, max],
  )

  const changeValue = useCallback(
    (newValue: number | string | undefined) => {
      const numValue = newValue === "" || newValue === undefined ? undefined : Number(newValue)
      const hasChanged = propsValue !== numValue

      if (isValid(numValue) && hasChanged) {
        if (onChange) onChange(numValue)
        setValue(numValue)
      } else if (!isValid(numValue) && hasChanged) {
        setValue(undefined)
      }
      setDirtyValue(newValue === "" ? undefined : newValue)
    },
    [propsValue, onChange, isValid],
  )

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
        step={rangeStep}
        value={propsValue}
        onChange={onChange}
      />
    )
  }

  const displayValue = editing ? dirtyValue : value
  const isInputInvalid = editing && !isValid(dirtyValue)

  return (
    <Input
      controlSize={controlSize}
      density={density}
      adornment={adornment}
      aria-label={ariaLabel}
      aria-invalid={isInputInvalid ? true : undefined}
      spellCheck="false"
      centered={centered}
      className={cn("w-full", className)}
      placeholder={defaultValue?.toString()}
      value={displayValue === undefined ? "" : displayValue}
      onChange={(e) => changeValue(e.target.value)}
      onFocus={() => setEditing(true)}
      onBlur={() => setEditing(false)}
      required={required}
      data-wd-key={dataWdKey}
    />
  )
}
