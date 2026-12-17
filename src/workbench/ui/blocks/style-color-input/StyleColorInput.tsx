import { formatPickerValue } from "./format-picker-value"
import Color from "color"
import { useId, useRef, useState } from "react"

import { Popover, PopoverContent, PopoverTrigger } from "../../components/popover"
import { cn } from "../../lib/utils"

import {
  ColorPicker,
  ColorPickerAlpha,
  ColorPickerEyeDropper,
  ColorPickerFormat,
  ColorPickerHue,
  ColorPickerOutput,
  ColorPickerSelection,
} from "./ColorPicker"
import type { StyleColorInputProps, StyleColorPopoverOpenChangeDetails } from "./types"

function shouldKeepPopoverOpenForColorInput(
  isOpen: boolean,
  eventDetails: StyleColorPopoverOpenChangeDetails | undefined,
  input: HTMLInputElement | null,
) {
  if (isOpen || !input) return false
  if (eventDetails?.reason !== "outside-press" && eventDetails?.reason !== "focus-out") {
    return false
  }

  const target = eventDetails.event?.target
  const eventStartedFromInput = target instanceof Node && input.contains(target)
  const inputStillHasFocus = input.ownerDocument.activeElement === input

  return eventStartedFromInput || inputStillHasFocus
}

export function StyleColorInput({
  value,
  defaultValue = "#000000",
  name,
  style,
  mode = "button-input",
  layout = "swatch-input",
  open,
  inputPlaceholder,
  swatchLabel,
  "aria-label": ariaLabel,
  onOpenChange,
  onTextChange,
  onPickerChange,
  onTextFocus,
  onTextBlur,
  palette,
  paletteLabel = "Palette",
  emptyColor = false,
  disabled = false,
  controlSize = "sm",
  renderPicker,
}: StyleColorInputProps) {
  const swatchSizeClass =
    controlSize === "lg" ? "size-9" : controlSize === "default" ? "size-8" : "size-7"
  const inputSizeClass =
    controlSize === "lg" ? "h-9 px-3" : controlSize === "default" ? "h-8 px-2.5" : "h-7 px-2"
  const reactId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const [textMode, setTextMode] = useState<"display" | "focus" | "typing">("display")
  const isUnset = emptyColor && !value
  const swatchValue = value || defaultValue
  const displayValue = swatchValue || "#000000"
  // 未聚焦时把 rgb()/hsl() 显示为 HEX，便于阅读；编辑时显示原始值，不改写样式中的格式
  const textValue = isUnset
    ? ""
    : textMode === "typing"
      ? displayValue
      : textMode === "focus"
        ? compactHex(displayValue)
        : toHexDisplay(displayValue)
  const isControlled = open !== undefined
  const isOpen = open ?? uncontrolledOpen
  const hasButton = mode === "button" || mode === "button-input"
  const hasInput = mode === "input" || mode === "button-input"

  const updateOpen = (nextOpen: boolean, details?: StyleColorPopoverOpenChangeDetails) => {
    if (!isControlled) setUncontrolledOpen(nextOpen)
    onOpenChange?.(nextOpen, details)
  }

  const setOpen = (nextOpen: boolean, details?: StyleColorPopoverOpenChangeDetails) => {
    if (disabled && nextOpen) {
      return
    }
    if (shouldKeepPopoverOpenForColorInput(nextOpen, details, inputRef.current)) {
      details?.cancel?.()
      return
    }

    updateOpen(nextOpen, details)
  }

  const handlePickerChange = (nextValue: unknown, formatted?: string) => {
    if (onPickerChange) {
      onPickerChange(nextValue, formatted)
      return
    }

    const colorValue = formatPickerValue(nextValue, formatted)
    if (colorValue) onTextChange?.(colorValue)
  }

  const picker = isOpen
    ? (renderPicker?.({
        value: displayValue,
        close: () => updateOpen(false),
      }) ?? (
        <div className="flex flex-col gap-3">
          <ColorPicker value={displayValue} onChange={handlePickerChange} className="w-64">
            <ColorPickerSelection className="h-48 w-full" />
            <div className="flex flex-col gap-2">
              <ColorPickerHue />
              <ColorPickerAlpha />
            </div>
            <div className="flex items-center gap-2">
              <ColorPickerOutput />
              <ColorPickerEyeDropper />
            </div>
            <ColorPickerFormat />
          </ColorPicker>
          {palette && palette.length > 0 && (
            <div className="flex w-64 flex-col gap-1.5 border-t border-border pt-2">
              <div className="text-body-sm text-muted-foreground">{paletteLabel}</div>
              <fieldset aria-label={paletteLabel} className="flex flex-wrap gap-1">
                {palette.map((color) => (
                  <button
                    key={color}
                    type="button"
                    title={color}
                    aria-label={color}
                    aria-pressed={value === color}
                    onClick={() => handlePickerChange(undefined, color)}
                    className="bg-(--palette-bg) size-4 cursor-pointer rounded-sm border border-border transition-transform hover:scale-110 aria-pressed:outline-2 aria-pressed:outline-offset-1 aria-pressed:outline-primary"
                    style={{ "--palette-bg": color } as React.CSSProperties}
                  />
                ))}
              </fieldset>
            </div>
          )}
        </div>
      ))
    : null

  const swatch = hasButton ? (
    <PopoverTrigger
      render={
        <button
          type="button"
          disabled={disabled}
          aria-label={swatchLabel ?? ariaLabel ?? "Open color picker"}
          className={cn(
            "relative shrink-0 cursor-pointer rounded-md border border-input bg-background transition-colors hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-50",
            swatchSizeClass,
            isUnset
              ? "bg-swatch-unset overflow-hidden"
              : swatchValue
                ? "bg-(--swatch-bg)"
                : "bg-foreground",
          )}
          style={
            !isUnset && swatchValue ? ({ "--swatch-bg": swatchValue } as React.CSSProperties) : undefined
          }
        />
      }
    />
  ) : null

  const renderInput = (openPickerOnInteract: boolean) => (
    <input
      id={reactId}
      ref={inputRef}
      disabled={disabled}
      aria-label={ariaLabel}
      spellCheck="false"
      autoComplete="off"
      className={cn(
        "w-full rounded-md bg-input-surface text-body-sm transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-50",
        inputSizeClass,
        "border border-input hover:border-border-strong focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20",
      )}
      style={style}
      name={name}
      placeholder={inputPlaceholder ?? defaultValue}
      value={textValue}
      title={textValue !== displayValue ? displayValue : undefined}
      onChange={(event) => {
        setTextMode("typing")
        onTextChange?.(event.target.value)
      }}
      onFocus={() => {
        if (disabled) return
        setTextMode("focus")
        onTextFocus?.()
        if (openPickerOnInteract) setOpen(true)
      }}
      onClick={() => {
        if (disabled) return
        if (openPickerOnInteract) setOpen(true)
      }}
      onBlur={() => {
        setTextMode("display")
        onTextBlur?.()
      }}
    />
  )

  if (mode === "input") {
    return (
      <div className="flex w-full items-center">
        <Popover open={isOpen} onOpenChange={setOpen}>
          <div className="relative w-full">
            <PopoverTrigger
              render={
                <button
                  type="button"
                  aria-hidden="true"
                  tabIndex={-1}
                  className="pointer-events-none absolute inset-0 size-full opacity-0"
                />
              }
            />
            {renderInput(true)}
          </div>
          <PopoverContent padding="comfortable" className="w-auto" align="start">
            {picker}
          </PopoverContent>
        </Popover>
      </div>
    )
  }

  const input = hasInput ? renderInput(mode === "button-input") : null
  const controls =
    layout === "input-swatch" ? (
      <>
        {input}
        <Popover open={isOpen} onOpenChange={setOpen}>
          {swatch}
          <PopoverContent padding="comfortable" className="w-auto" align="start">
            {picker}
          </PopoverContent>
        </Popover>
      </>
    ) : (
      <>
        <Popover open={isOpen} onOpenChange={setOpen}>
          {swatch}
          <PopoverContent padding="comfortable" className="w-auto" align="start">
            {picker}
          </PopoverContent>
        </Popover>
        {input}
      </>
    )

  return <div className="flex w-full items-center gap-2">{controls}</div>
}

const COLOR_FUNCTION_RE = /^\s*(rgba?|hsla?)\(/i

function compactHex(value: string) {
  // Only identical pairs can be shortened without losing color or alpha precision.
  return value.replace(/^#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3(?:([0-9a-f])\4)?$/i, "#$1$2$3$4")
}

/** 将颜色函数转换为 HEX，优先显示无损简写。 */
export function toHexDisplay(value: string): string {
  if (!COLOR_FUNCTION_RE.test(value)) return compactHex(value)
  try {
    const color = Color(value)
    return compactHex((color.alpha() < 1 ? color.hexa() : color.hex()).toUpperCase())
  } catch {
    return value
  }
}
