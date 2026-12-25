import { useCallback, useMemo, useState } from "react"
import type * as React from "react"

import { InputNumber as BaseInputNumber } from "../../components/input-number"
import { Slider } from "../../components/slider"
import { cn } from "../../lib/utils"

export type NumberRangeInputProps = {
  value?: number
  defaultValue?: number
  min?: number
  max?: number
  step?: number
  onChange?(value: number | undefined): unknown
  required?: boolean
  disabled?: boolean
  name?: string
  "data-wd-key"?: string
  "aria-label"?: string
  className?: string
  controlSize?: "sm" | "default" | "lg"
  sliderClassName?: string
  inputClassName?: string
  unit?: React.ReactNode
}

function getRangeValue(
  val: number | string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (val === undefined || val === "") return fallback
  const parsed = Number(val)
  return Number.isNaN(parsed) ? fallback : Math.max(min, Math.min(max, parsed))
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function decimalPlaces(value: number): number {
  const [mantissa, exponent = "0"] = String(value).split("e")
  const [, fraction = ""] = mantissa.split(".")
  return Math.max(0, fraction.length - Number(exponent))
}

function roundToPrecision(value: number, precision: number): number {
  return Number(value.toFixed(precision))
}

function snapToStep(
  value: number,
  min: number,
  max: number,
  step: number,
  precision: number,
): number {
  if (!step || value <= min || value >= max) return clamp(value, min, max)
  const snapped = Math.round((value - min) / step) * step + min
  return clamp(roundToPrecision(snapped, precision), min, max)
}

function formatNumberValue(value: number | string | undefined, precision: number) {
  if (value === undefined || value === "") return ""
  if (typeof value === "string") return value
  return String(roundToPrecision(value, precision))
}

function inputWidthValue(
  value: number | string | undefined,
  min: number,
  max: number,
  precision: number,
): string {
  const signed = min < 0 || max < 0
  const integerLength = Math.max(
    1,
    ...[min, max].map((candidate) => Math.trunc(Math.abs(candidate)).toString().length),
  )
  const steppedLength = integerLength + (signed ? 1 : 0) + (precision > 0 ? precision + 1 : 0)
  const candidates = [value, min, max].map((candidate) => formatNumberValue(candidate, precision))
  const numericLength = Math.max(
    1,
    ...candidates.map((candidate) => candidate.length),
    steppedLength,
  )

  // Native number inputs reserve space for browser stepper controls, so the
  // visible text needs extra room beyond its character count.
  return `clamp(4.5rem, calc(${numericLength}ch + 2.75rem), 9rem)`
}

/**
 * Compact numeric input paired with a single-thumb range slider.
 * Accepts typed numbers, clamps slider values to min/max, and snaps slider
 * movement to `step`.
 */
export function NumberRangeInput({
  value: propsValue,
  defaultValue,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  required,
  disabled,
  name,
  "data-wd-key": dataWdKey,
  "aria-label": ariaLabel,
  className,
  controlSize = "sm",
  sliderClassName,
  inputClassName,
  unit,
}: NumberRangeInputProps) {
  const precision = Math.min(
    Math.max(decimalPlaces(min), decimalPlaces(max), decimalPlaces(step)),
    8,
  )
  const [editing, setEditing] = useState(false)
  const [editingRange, setEditingRange] = useState(false)
  const [value, setValue] = useState(propsValue)
  const [dirtyValue, setDirtyValue] = useState<number | string | undefined>(propsValue)
  const [prevProps, setPrevProps] = useState(propsValue)
  const [prevEditing, setPrevEditing] = useState(editing)

  // Keep local edit state stable while the user is typing, then resync from
  // controlled props once the edit commits.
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
      if (num < min) return false
      if (num > max) return false
      return true
    },
    [min, max],
  )

  const changeValue = useCallback(
    (newValue: number | string | undefined) => {
      const parsedValue = newValue === "" || newValue === undefined ? undefined : Number(newValue)
      const numValue =
        typeof parsedValue === "number" ? roundToPrecision(parsedValue, precision) : parsedValue
      const hasChanged = propsValue !== numValue

      if (isValid(numValue) && hasChanged) {
        onChange?.(numValue)
        setValue(numValue)
      } else if (!isValid(numValue) && hasChanged) {
        setValue(undefined)
      }
      setDirtyValue(isValid(numValue) ? numValue : newValue)
    },
    [propsValue, onChange, isValid, precision],
  )

  const resetValue = useCallback(() => {
    setEditing(false)
    if (dirtyValue === undefined || dirtyValue === "") return

    if (!isValid(dirtyValue)) {
      if (isValid(propsValue)) {
        changeValue(propsValue)
        setDirtyValue(propsValue)
      } else {
        changeValue(undefined)
        setDirtyValue(undefined)
      }
    }
  }, [dirtyValue, propsValue, isValid, changeValue])

  const onChangeRange = (next: number | readonly number[]) => {
    const raw = Array.isArray(next) ? next[0] : (next as number)
    if (raw === undefined) return
    const nextValue = clamp(raw, min, max)
    setValue(nextValue)
    setDirtyValue(nextValue)
    onChange?.(nextValue)
  }

  const rangeState = useMemo(() => {
    const displayValue = editing ? dirtyValue : value
    const inputValue = editingRange ? value : displayValue
    const fallbackValue = defaultValue ?? min
    const sliderValue = snapToStep(
      getRangeValue(editingRange ? value : displayValue, fallbackValue, min, max),
      min,
      max,
      step,
      precision,
    )
    return {
      inputValue,
      sliderValue,
    }
  }, [editing, dirtyValue, editingRange, value, defaultValue, min, max, step, precision])
  const isInputInvalid = editing && !isValid(dirtyValue)

  return (
    <div className={cn("flex w-full items-center gap-2", className)}>
      <Slider
        aria-label={ariaLabel}
        className={cn("flex-1", sliderClassName)}
        data-wd-key={dataWdKey ? `${dataWdKey}-range` : undefined}
        disabled={disabled}
        max={max}
        min={min}
        step={step}
        value={rangeState.sliderValue}
        onBlur={() => {
          setEditing(false)
          setEditingRange(false)
          setDirtyValue(value)
        }}
        onPointerDown={() => {
          setEditing(true)
          setEditingRange(true)
        }}
        onPointerUp={() => {
          setEditing(false)
          setEditingRange(false)
        }}
        onValueCommitted={() => {
          setEditing(false)
          setEditingRange(false)
        }}
        onValueChange={onChangeRange}
      />
      <BaseInputNumber
        allowOutOfRange
        aria-label={ariaLabel}
        aria-invalid={isInputInvalid ? true : undefined}
        className={cn("w-(--range-input-w) shrink-0", inputClassName)}
        controlSize={controlSize}
        controls="compact"
        data-wd-key={dataWdKey ? `${dataWdKey}-text` : undefined}
        disabled={disabled}
        max={max}
        min={min}
        name={name}
        placeholder={defaultValue?.toString()}
        required={required}
        step={step}
        style={
          {
            "--range-input-w": inputWidthValue(rangeState.inputValue, min, max, precision),
          } as React.CSSProperties
        }
        unit={unit}
        value={
          typeof rangeState.inputValue === "number" && Number.isFinite(rangeState.inputValue)
            ? roundToPrecision(rangeState.inputValue, precision)
            : null
        }
        onBlur={() => {
          resetValue()
        }}
        onFocus={() => setEditing(true)}
        onValueChange={(next) => changeValue(next === null ? "" : next)}
      />
    </div>
  )
}
