import { useTranslation } from "react-i18next"
import React, { useState, useMemo, useEffect, useId, useRef } from "react"
import throttle from "lodash.throttle"
import { useActiveColorStore } from "../lib/store/active-color-store"
import { StyleColorInput, type StyleColorInputMode } from "../ui/blocks/style-color-input/index"

export type InputColorProps = {
  onChange(...args: unknown[]): unknown
  name?: string
  value?: string
  doc?: string
  style?: React.CSSProperties
  default?: string
  mode?: StyleColorInputMode
  palette?: string[]
  "aria-label"?: string
}

const InputColor: React.FC<InputColorProps> = ({
  onChange,
  name,
  value,
  style,
  default: defaultValue,
  mode = "button-input",
  palette,
  "aria-label": ariaLabel,
}) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const id = useId()

  const isActive = useActiveColorStore((state) => state.activeId === id)
  const activeColor = useActiveColorStore((state) =>
    state.activeId === id ? state.activeColor : undefined,
  )
  const setActiveColor = useActiveColorStore((state) => state.setActiveColor)
  const updateColor = useActiveColorStore((state) => state.updateColor)
  const clearActiveColor = useActiveColorStore((state) => state.clearActiveColor)

  // The display value is the active color if this component is active, otherwise the prop value.
  // This effectively decouples the UI from the prop loop during editing.
  const displayValue = isActive ? activeColor || "" : value || defaultValue || "#000000"

  // Sync prop changes to store if we are NOT active (e.g. undo/redo)
  // If we ARE active, we ignore prop changes to prevent "jump back"
  useEffect(() => {
    if (!isActive && open) {
      // If opened but not yet active in store (edge case), or ensures sync on re-open
      setActiveColor(id, value || defaultValue || "#000000")
    }
  }, [open, value, defaultValue, isActive, id, setActiveColor])

  // Stable ref so throttle doesn't reset when parent passes a new onChange identity
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  // Throttle updates to prevent lag during drag — created once
  const throttledOnChange = useMemo(
    () => throttle((v: string | undefined) => onChangeRef.current(v), 1000 / 30),
    [],
  )

  // Cancel throttle on unmount
  useEffect(() => {
    return () => {
      throttledOnChange.cancel()
    }
  }, [throttledOnChange])

  const handleUpdate = (v: unknown, formatted?: string) => {
    // If we have a formatted string from the picker (based on mode), use it directly.
    // This allows the input to match the picker's mode (Hex, HSL, etc.)
    if (formatted) {
      updateColor(formatted)
      throttledOnChange(formatted)
      return
    }

    // Fallback for safety or initial loads
    // Convert [r, g, b, a] to rgba string for compatibility
    if (!Array.isArray(v)) return
    const [r, g, b, rawA] = v
    // Round RGB to integers, keep Alpha as float
    const safeR = Math.round(Number(r) || 0)
    const safeG = Math.round(Number(g) || 0)
    const safeB = Math.round(Number(b) || 0)
    const a = typeof rawA === "number" && !Number.isNaN(rawA) ? rawA : 1
    const newValue = `rgba(${safeR}, ${safeG}, ${safeB}, ${a})`

    updateColor(newValue)
    throttledOnChange(newValue)
  }

  const handleOpenChange = (isOpen: boolean) => {
    setOpen(isOpen)
    if (isOpen) {
      setActiveColor(id, value || defaultValue || "#000000")
    } else {
      // Finish pending edits once. Re-emitting the current value here creates
      // a duplicate history entry immediately before an outside Undo click.
      if (isActive) {
        throttledOnChange.flush()
        clearActiveColor()
      }
    }
  }

  return (
    <StyleColorInput
      aria-label={ariaLabel}
      defaultValue={defaultValue}
      emptyColor={!defaultValue && !value}
      inputPlaceholder={defaultValue ?? t("Unset")}
      mode={mode}
      name={name}
      open={open}
      palette={palette}
      paletteLabel={t("Colors used in this style")}
      style={style}
      swatchLabel={ariaLabel ?? t("Open color picker")}
      value={displayValue}
      onOpenChange={handleOpenChange}
      onPickerChange={handleUpdate}
      onTextBlur={() => {
        if (isActive) {
          throttledOnChange.flush()
          if (!open) clearActiveColor()
        }
      }}
      onTextChange={(val) => {
        if (!isActive) {
          setActiveColor(id, val)
        } else {
          updateColor(val)
        }
        throttledOnChange(val === "" ? undefined : val)
      }}
    />
  )
}

export default InputColor
