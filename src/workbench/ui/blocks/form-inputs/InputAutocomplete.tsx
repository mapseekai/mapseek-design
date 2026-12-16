import React from "react"
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from "../../components/combobox"

export type InputAutocompleteProps = {
  emptyText?: string
  controlSize?: "sm" | "default"
  value?: string
  options?: string[][]
  onChange?(value: string | undefined): unknown
  "aria-label"?: string
}

const EMPTY_OPTIONS: string[][] = []
const NOOP = () => {}

export function InputAutocomplete({
  value,
  emptyText,
  controlSize,
  options = EMPTY_OPTIONS,
  onChange = NOOP,
  "aria-label": ariaLabel,
}: InputAutocompleteProps) {
  const labels = React.useMemo(() => new Map(options.map(([key, label]) => [key, label || key])), [options])
  const items = React.useMemo(() => Array.from(labels.keys()), [labels])
  const [inputValue, setInputValue] = React.useState(value || "")
  const [prevValue, setPrevValue] = React.useState(value)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const blurTimerRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    return () => {
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current)
      }
    }
  }, [])

  // Sync external value into local state on change (adjust-during-render;
  // equivalent to the prior useEffect([value])).
  if (value !== prevValue) {
    setPrevValue(value)
    setInputValue(value || "")
  }

  const handleValueChange = (val: string | null) => {
    const resolvedValue = val || ""
    setInputValue(resolvedValue)
    onChange(resolvedValue === "" ? undefined : resolvedValue)

    // Remove focus highlight after selection (deferred to avoid blocking selection logic)
    if (inputRef.current) {
      const el = inputRef.current
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current)
      }
      blurTimerRef.current = window.setTimeout(() => el.blur(), 0)
    }
  }

  return (
    <div className="w-full" data-slot="input-autocomplete">
      <Combobox items={items} value={inputValue} onValueChange={handleValueChange}>
        <ComboboxInput
          controlSize={controlSize}
          ref={inputRef}
          value={inputValue}
          onChange={(event) => setInputValue(event.currentTarget.value)}
          onBlur={(event) => {
            const next = event.currentTarget.value
            if (next !== (value ?? "")) onChange(next || undefined)
          }}
          placeholder=""
          aria-label={ariaLabel}
          className="w-full"
          showTrigger={false}
        />
        {options.length > 0 && (
          <ComboboxContent className="min-w-50">
            {emptyText && <ComboboxEmpty>{emptyText}</ComboboxEmpty>}
            <ComboboxList>
              {(key: string) => (
                <ComboboxItem key={key} value={key}>
                  {labels.get(key)}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        )}
      </Combobox>
    </div>
  )
}
