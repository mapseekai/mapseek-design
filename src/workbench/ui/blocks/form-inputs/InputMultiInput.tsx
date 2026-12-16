import { Choice } from "../../components/choice"
import React from "react"

export type InputMultiInputProps = {
  icons?: Record<string, React.ReactNode>
  name?: string
  value: string
  options: (string | [string, string])[]
  onChange(...args: unknown[]): unknown
  "aria-label"?: string
  controlSize?: "sm" | "default" | "lg"
}

export const InputMultiInput: React.FC<InputMultiInputProps> = ({
  name,
  value,
  options: propsOptions,
  icons,
  onChange,
  "aria-label": ariaLabel,
  controlSize = "sm",
}) => {
  // Accept either ["value", "label"] tuples or a flat string[] (which expands
  // to [v, v]); normalize to tuples.
  const options: [string, string][] =
    propsOptions.length > 0 && !Array.isArray(propsOptions[0])
      ? (propsOptions as string[]).map((v) => [v, v])
      : (propsOptions as [string, string][])

  const groupId = React.useId()
  const selectedValue = value || (options.length > 0 ? options[0][0] : undefined)
  return (
    <fieldset className="m-0 flex min-w-0 items-center border-none p-0" aria-label={ariaLabel}>
      {options.map(([val, label]) => {
        const isSelected = val === selectedValue
        return (
          <Choice
            key={val}
            icon={!!icons?.[val]}
            title={icons?.[val] ? label : undefined}
            checked={isSelected}
            name={name ? `${name}-${groupId}` : groupId}
            value={val}
            onChange={() => {
              if (!isSelected) onChange(val)
            }}
            size={controlSize}
          >
            {icons?.[val] ?? label}
          </Choice>
        )
      })}
    </fieldset>
  )
}
