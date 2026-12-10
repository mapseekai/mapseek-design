import React, { useState } from "react"
import { IconDots, IconPlus, IconTrash } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { InputNumber } from "../ui/blocks/form-inputs/index"
import { Button } from "../ui/components/button"
import { cn } from "../lib/utils"

export type InputLineDasharrayProps = {
  value?: number[]
  onChange?(value: number[] | undefined): void
  "aria-label"?: string
  inlineRows?: boolean
}

export type LineDasharrayRowsProps = {
  value: number[]
  onChange(next: number[]): void
  aligned?: boolean
}

export const LineDasharrayRows: React.FC<LineDasharrayRowsProps> = ({
  value,
  onChange,
  aligned = true,
}) => {
  const { t } = useTranslation()

  return (
    <div className="min-w-0">
      {value.map((num, idx) => {
        const pairIndex = Math.floor(idx / 2) + 1
        const baseLabel = idx % 2 === 0 ? t("Dash length") : t("Gap length")
        const rowLabel = pairIndex > 1 ? `${baseLabel} ${pairIndex}` : baseLabel

        return (
          <div key={idx} className="flex items-center gap-2 py-1">
            <span
              className={cn(
                "shrink-0 truncate text-body-sm",
                aligned ? "w-[108px] font-medium text-muted-foreground" : "w-[68px] text-muted-foreground",
              )}
            >
              {rowLabel}
            </span>
            <div className="min-w-0 flex-1">
              <InputNumber
                aria-label={rowLabel}
                min={0}
                value={num}
                onChange={(next) => {
                  const updated = [...value]
                  updated[idx] = next ?? 0
                  onChange(updated)
                }}
              />
            </div>
            <div className="flex w-7 shrink-0 items-center justify-end">
              {idx >= 2 && (
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  className="text-muted-foreground hover:text-destructive"
                  aria-label={t("Remove array item")}
                  title={t("Remove array item")}
                  onClick={() => onChange(value.filter((_, i) => i !== idx))}
                >
                  <IconTrash size={14} stroke={1.75} />
                </Button>
              )}
            </div>
          </div>
        )
      })}
      <div className="flex items-center gap-2 py-1">
        {aligned && <span className="w-[108px] shrink-0" aria-hidden="true" />}
        <div className="min-w-0 flex-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="w-full border-dashed text-muted-foreground hover:border-border-strong hover:text-foreground"
            onClick={() => onChange([...value, 2])}
          >
            <IconPlus size={14} stroke={1.75} />
            {t("Add")}
          </Button>
        </div>
        {aligned && <span className="w-7 shrink-0" aria-hidden="true" />}
      </div>
    </div>
  )
}

type DashPresetId = "solid" | "dash" | "long-dash" | "dot" | "custom"

const DASH_PRESETS: Array<{
  id: Exclude<DashPresetId, "custom">
  labelKey: string
  pattern: number[] | undefined
  svgDash?: string
}> = [
  { id: "solid", labelKey: "Solid line", pattern: undefined },
  { id: "dash", labelKey: "Dashed line", pattern: [4, 2], svgDash: "5 2.5" },
  { id: "long-dash", labelKey: "Long dashed line", pattern: [8, 4], svgDash: "8 3" },
  { id: "dot", labelKey: "Dotted line", pattern: [1, 2], svgDash: "1.5 2.5" },
]

function matchesPattern(a: number[] | undefined, b: number[] | undefined): boolean {
  if (!a || a.length === 0) return b === undefined
  if (!b) return false
  return a.length === b.length && a.every((v, idx) => v === b[idx])
}

export const InputLineDasharray: React.FC<InputLineDasharrayProps> = ({
  value,
  onChange,
  "aria-label": ariaLabel,
  inlineRows = true,
}) => {
  const { t } = useTranslation()
  const matchedPreset = DASH_PRESETS.find((preset) => matchesPattern(value, preset.pattern))
  const [forceCustom, setForceCustom] = useState(false)
  const activeId: DashPresetId =
    forceCustom || (!matchedPreset && value && value.length > 0)
      ? "custom"
      : (matchedPreset?.id ?? "solid")

  return (
    <div className="min-w-0 space-y-1.5">
      <fieldset
        className="m-0 flex min-w-0 items-center border-none p-0"
        aria-label={ariaLabel}
      >
        {DASH_PRESETS.map((preset) => {
          const selected = activeId === preset.id
          const label = t(preset.labelKey)
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={label}
              title={label}
              onClick={() => {
                setForceCustom(false)
                onChange?.(preset.pattern ? [...preset.pattern] : undefined)
              }}
              className={cn(
                "z-0 -ml-px flex h-7 min-w-0 flex-1 cursor-pointer items-center justify-center border border-input px-0.5 transition-colors first:ml-0 hover:bg-muted/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
                selected
                  ? "z-10 border-primary/50 bg-selection-bg text-primary hover:bg-selection-bg"
                  : "bg-card text-muted-foreground",
              )}
            >
              <svg
                width="16"
                height="8"
                viewBox="0 0 22 8"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <line
                  x1="1"
                  y1="4"
                  x2="21"
                  y2="4"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap={preset.id === "dot" ? "round" : "butt"}
                  strokeDasharray={preset.svgDash}
                />
              </svg>
            </button>
          )
        })}
        <button
          type="button"
          role="radio"
          aria-checked={activeId === "custom"}
          aria-label={t("Custom dasharray")}
          title={t("Custom dasharray")}
          onClick={() => {
            setForceCustom(true)
            if (!value || value.length === 0) {
              onChange?.([4, 2])
            }
          }}
          className={cn(
            "z-0 -ml-px flex h-7 min-w-0 flex-1 cursor-pointer items-center justify-center border border-input px-0.5 transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
            activeId === "custom"
              ? "z-10 border-primary/50 bg-selection-bg text-primary hover:bg-selection-bg"
              : "bg-card text-muted-foreground",
          )}
        >
          <IconDots size={14} stroke={1.75} aria-hidden="true" />
        </button>
      </fieldset>

      {inlineRows && Array.isArray(value) && value.length > 0 && (
        <LineDasharrayRows value={value} onChange={(next) => onChange?.(next)} aligned={false} />
      )}
    </div>
  )
}

export default InputLineDasharray
