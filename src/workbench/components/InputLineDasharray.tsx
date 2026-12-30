import { Choice } from "../ui/components/choice"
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
  inlineRows?: boolean | "custom"
}

export type LineDasharrayRowsProps = {
  value: number[]
  onChange(next: number[]): void
  aligned?: boolean
  /** Library presets require complete dash/gap pairs. Other line editors allow individual entries. */
  paired?: boolean
}

export const LineDasharrayRows: React.FC<LineDasharrayRowsProps> = ({
  value,
  onChange,
  aligned = true,
  paired = false,
}) => {
  const { t } = useTranslation()

  return (
    <div className={cn("min-w-0", paired && "grid gap-x-3 sm:grid-cols-2")}>
      {value.map((num, idx) => {
        const pairIndex = Math.floor(idx / 2) + 1
        const baseLabel = idx % 2 === 0 ? t("Dash length") : t("Gap length")
        const rowLabel = pairIndex > 1 ? `${baseLabel} ${pairIndex}` : baseLabel
        const removeLabel = paired ? t("Remove dash pair {{index}}", { index: pairIndex }) : t("Remove array item")

        return (
          <div key={idx} className="flex min-w-0 items-center gap-2 py-1">
            <span
              title={rowLabel}
              className={cn(
                "shrink-0 truncate text-body-sm",
                paired && "sm:w-27",
                aligned ? "w-27 font-medium text-muted-foreground" : "w-17 text-muted-foreground",
              )}
            >
              {rowLabel}
            </span>
            <div className="min-w-0 flex-1">
              <InputNumber
                aria-label={rowLabel}
                min={0}
                rangeStep={0.5}
                value={num}
                onChange={(next) => {
                  const updated = [...value]
                  updated[idx] = next ?? 0
                  onChange(updated)
                }}
              />
            </div>
            <div className="flex w-7 shrink-0 items-center justify-end">
              {idx >= 2 && (!paired || idx % 2 === 1) && (
                <Button
                  type="button"
                  size="icon-xs"
                  variant="destructive-ghost"
                  aria-label={removeLabel}
                  title={removeLabel}
                  onClick={() => onChange(value.filter((_, i) => i !== idx && (!paired || i !== idx - 1)))}
                >
                  <IconTrash size={14} stroke={1.75} />
                </Button>
              )}
            </div>
          </div>
        )
      })}
      <div className={cn("flex items-center gap-2 py-1", paired && "sm:col-span-2")}>
        {aligned && <span className="w-27 shrink-0" aria-hidden="true" />}
        <div className="min-w-0 flex-1">
          <Button
            type="button"
            size="sm"
            variant="dashed"
            className="w-full"
            onClick={() => onChange(paired ? [...value, 2, 2] : [...value, 2])}
          >
            <IconPlus data-icon="inline-start" stroke={1.75} />
            {paired ? t("Add dash pair") : t("Add")}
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

const InputLineDasharray: React.FC<InputLineDasharrayProps> = ({
  value,
  onChange,
  "aria-label": ariaLabel,
  inlineRows = true,
}) => {
  const { t } = useTranslation()
  const matchedPreset = DASH_PRESETS.find((preset) => matchesPattern(value, preset.pattern))
  const groupId = React.useId()
  const [forceCustom, setForceCustom] = useState(false)
  const activeId: DashPresetId =
    forceCustom || (!matchedPreset && value && value.length > 0)
      ? "custom"
      : (matchedPreset?.id ?? "solid")

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <fieldset
        className="m-0 flex min-w-0 items-center border-none p-0"
        aria-label={ariaLabel}
      >
        {DASH_PRESETS.map((preset) => {
          const selected = activeId === preset.id
          const label = t(preset.labelKey)
          return (
            <Choice
              key={preset.id}
              checked={selected}
              name={groupId} value={preset.id}
              title={label}
              onChange={() => {
                setForceCustom(false)
                onChange?.(preset.pattern ? [...preset.pattern] : undefined)
              }}
              icon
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
            </Choice>
          )
        })}
        <Choice
          checked={activeId === "custom"}
          name={groupId} value="custom"
          title={t("Custom dasharray")}
          onChange={() => {
            setForceCustom(true)
            if (!value || value.length === 0) {
              onChange?.([4, 2])
            }
          }}
          icon
        >
          <IconDots size={14} stroke={1.75} aria-hidden="true" />
        </Choice>
      </fieldset>

      {(inlineRows === true || (inlineRows === "custom" && activeId === "custom")) &&
        Array.isArray(value) && value.length > 0 && (
        <LineDasharrayRows value={value} onChange={(next) => onChange?.(next)} aligned={false} />
      )}
    </div>
  )
}

export default InputLineDasharray
