import { useId, type ReactNode } from "react"

export type InputLineChoiceKind = "line-cap" | "line-join"

export type InputLineChoiceProps = {
  kind: InputLineChoiceKind
  value?: unknown
  default?: string
  name?: string
  onChange?(value: string): void
  translate?(label: string): string
  "aria-label"?: string
}

const CAP_OPTIONS: Array<{ value: string; labelKey: string; glyph: ReactNode }> = [
  {
    value: "butt",
    labelKey: "Butt",
    glyph: (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M2 4H12V12H2" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="12" cy="8" r="1.5" fill="currentColor" />
      </svg>
    ),
  },
  {
    value: "round",
    labelKey: "Round",
    glyph: (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M2 4H10A4 4 0 0 1 10 12H2"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <circle cx="10" cy="8" r="1.5" fill="currentColor" />
      </svg>
    ),
  },
  {
    value: "square",
    labelKey: "Square",
    glyph: (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M2 4H14V12H2" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="10" cy="8" r="1.5" fill="currentColor" />
      </svg>
    ),
  },
]

const JOIN_OPTIONS: Array<{ value: string; labelKey: string; glyph: ReactNode }> = [
  {
    value: "bevel",
    labelKey: "Bevel",
    glyph: (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3 13V6L6 3H13" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 13V8H13" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    value: "round",
    labelKey: "Round",
    glyph: (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3 13V8A5 5 0 0 1 8 3H13" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 13V8H13" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    value: "miter",
    labelKey: "Miter",
    glyph: (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3 13V3H13" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 13V8H13" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    ),
  },
]

export function InputLineChoice({
  kind,
  value,
  default: defaultValue,
  name,
  onChange,
  translate,
  "aria-label": ariaLabel,
}: InputLineChoiceProps) {
  const groupId = useId()
  const groupName = name ? name + groupId : groupId
  const options = kind === "line-cap" ? CAP_OPTIONS : JOIN_OPTIONS
  const specDefault = kind === "line-cap" ? "butt" : "miter"
  const selectedValue = value === undefined ? defaultValue ?? specDefault : value

  return (
    <fieldset
      className="design-line-choice"
      aria-label={ariaLabel}
    >
      {options.map((option) => {
        const isSelected = option.value === selectedValue
        const label = translate?.(option.labelKey) ?? option.labelKey
        return (
          <label key={option.value} title={label}>
            <input
              type="radio"
              aria-label={label}
              name={groupName}
              value={option.value}
              checked={isSelected}
              onChange={() => onChange?.(option.value)}
            />
            <span>{option.glyph}</span>
          </label>
        )
      })}
    </fieldset>
  )
}
