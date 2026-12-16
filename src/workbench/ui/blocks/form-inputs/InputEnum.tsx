import React from "react"
import { InputSelect } from "./InputSelect"
import { InputMultiInput } from "./InputMultiInput"

function optionsLabelLength(options: [string, string][]) {
  return options.reduce((sum, [, label]) => sum + label.length, 0)
}

export type InputEnumProps = {
  "data-wd-key"?: string
  value?: string
  style?: React.CSSProperties
  default?: string
  name?: string
  onChange(value: string): void
  options: [string, string][]
  "aria-label"?: string
  label?: string
  /** 下拉模式下的占位文案 */
  placeholder?: string
  controlSize?: "sm" | "default" | "lg"
}

/**
 * Enum picker that adapts to option count: ≤3 short options render as an inline
 * radio button group (InputMultiInput), otherwise as a dropdown (InputSelect).
 */
export const InputEnum: React.FC<InputEnumProps> = ({
  options,
  value,
  onChange,
  name,
  label,
  default: defaultValue,
  "aria-label": ariaLabel,
  placeholder,
  controlSize = "sm",
}) => {
  const currentValue = value || defaultValue || ""

  const canInline = options.length <= 3 && optionsLabelLength(options) <= 20
  const container = React.useRef<HTMLDivElement>(null)
  const layoutKey = canInline ? JSON.stringify([controlSize, options]) : ""
  const [overflowKey, setOverflowKey] = React.useState<string | null>(null)

  // Measure the translated buttons in their actual column, including borders and padding.
  React.useLayoutEffect(() => {
    const el = container.current
    if (!el || !layoutKey || typeof ResizeObserver === "undefined") return
    let minimum = 0
    const measure = () => {
      const group = el.querySelector("fieldset")
      if (group && group.scrollWidth > group.clientWidth) minimum = group.scrollWidth
      if (el.clientWidth) setOverflowKey(el.clientWidth < minimum ? layoutKey : null)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [layoutKey])

  return (
    <div ref={container} className="min-w-0 w-full">
      {canInline && overflowKey !== layoutKey ? (
        <InputMultiInput
          name={name}
          options={options}
          value={currentValue}
          onChange={onChange}
          aria-label={ariaLabel || label}
          controlSize={controlSize}
        />
      ) : (
        <InputSelect
          options={options}
          value={currentValue}
          onChange={onChange}
          aria-label={ariaLabel || label}
          placeholder={placeholder}
          size={controlSize}
        />
      )}
    </div>
  )
}
