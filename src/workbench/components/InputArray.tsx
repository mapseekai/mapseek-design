import { Label } from "../ui/components/label"
import { InputNumber, InputString } from "../ui/blocks/form-inputs/index"
import React, { useState } from "react"

export type InputArrayProps = {
  value?: (string | number | undefined)[]
  type?: string
  length?: number
  default?: (string | number | undefined)[]
  onChange?(value: (string | number | undefined)[] | undefined): unknown
  "aria-label"?: string
  label?: string
  // Per-component caption shown above each input — useful for fixed-arity
  // arrays like Center (lng / lat) where two unlabeled boxes are
  // ambiguous.
  itemLabels?: string[]
  hideItemLabels?: boolean
  rangeStep?: number
}

const InputArray: React.FC<InputArrayProps> = ({
  value: propsValue,
  type,
  length = 0,
  default: defaultValues,
  onChange,
  "aria-label": ariaLabel,
  label,
  itemLabels,
  hideItemLabels,
  rangeStep,
}) => {
  const propKey = JSON.stringify(propsValue ?? [])
  const [previousKey, setPreviousKey] = useState(propKey)
  const [internalValue, setInternalValue] = useState<(string | number | undefined)[]>(() =>
    Array.isArray(propsValue) ? [...propsValue] : [],
  )
  // Only an external value change resets the draft; an incomplete edit must survive a render.
  if (propKey !== previousKey) {
    setPreviousKey(propKey)
    setInternalValue(Array.isArray(propsValue) ? [...propsValue] : [])
  }

  const isComplete = (vals: (string | number | undefined)[]) => {
    if (vals.length < length) return false
    return Array(length)
      .fill(null)
      .every((_, i) => {
        const val = vals[i]
        return !(val === undefined || val === "")
      })
  }

  const changeValue = (idx: number, newValue: string | number | undefined) => {
    const nextValue = [...internalValue]
    nextValue[idx] = newValue

    setInternalValue(nextValue)

    if (isComplete(nextValue)) {
      onChange?.(nextValue)
    } else if (nextValue.every((item) => item === undefined || item === "")) {
      onChange?.(undefined)
    }
  }

  const containsValues =
    internalValue.length > 0 && !internalValue.every((val) => val === "" || val === undefined)

  const inputs = Array(length)
    .fill(null)
    .map((_, i) => {
      const itemLabel = itemLabels?.[i]
      const itemAriaLabel = [ariaLabel || label, itemLabel || String(i + 1)]
        .filter(Boolean)
        .join(" ")

      const inputEl =
        type === "number" ? (
          <InputNumber
            key={i}
            required={containsValues}
            aria-label={itemAriaLabel}
            rangeStep={rangeStep}
            onChange={(v) => changeValue(i, v)}
            default={containsValues || !defaultValues ? undefined : (defaultValues[i] as number)}
            value={internalValue[i] as number}
          />
        ) : (
          <InputString
            key={i}
            required={containsValues}
            aria-label={itemAriaLabel}
            onChange={(v) => changeValue(i, v)}
            default={containsValues || !defaultValues ? undefined : (defaultValues[i] as string)}
            value={internalValue[i] as string}
          />
        )

      if (itemLabel && !hideItemLabels) {
        return (
          <Label key={i} className="min-w-0 flex-col items-stretch">
            <span className="truncate text-center text-body-sm text-muted-foreground">{itemLabel}</span>
            {inputEl}
          </Label>
        )
      }
      return inputEl
    })

  // When per-item labels are provided, use a grid so the inputs stay aligned
  // in a single row instead of wrapping unevenly. Column count tracks length
  // (length-2 → x/y, length-4 → top/right/bottom/left). Static class strings
  // so Tailwind picks them up at build time.
  const gridColsClass = length === 2 ? "grid-cols-2" : length === 3 ? "grid-cols-3" : "grid-cols-4"
  const containerClass = itemLabels ? `grid gap-2 ${gridColsClass}` : "flex flex-wrap gap-2"
  return <div className={containerClass}>{inputs}</div>
}

export default InputArray
