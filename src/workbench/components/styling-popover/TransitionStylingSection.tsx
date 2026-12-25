import React from "react"
import { IconMinus, IconPlus } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { InputNumber } from "../../ui/blocks/form-inputs/index"
import { Button } from "../../ui/components/button"

type TransitionValue = {
  duration?: number
  delay?: number
}

export type TransitionSpec = {
  duration?: { minimum?: number; default?: number }
  delay?: { minimum?: number; default?: number }
}

type TransitionStylingSectionProps = {
  fieldName: string
  transitionValue?: TransitionValue
  transitionSpec?: TransitionSpec
  onChange(next: TransitionValue | undefined): void
}

export const TransitionStylingSection: React.FC<TransitionStylingSectionProps> = ({
  fieldName,
  transitionValue,
  transitionSpec,
  onChange,
}) => {
  const { t } = useTranslation()
  const enabled = transitionValue !== undefined
  const durationMin = transitionSpec?.duration?.minimum ?? 0
  const durationDefault = transitionSpec?.duration?.default ?? 300
  const delayMin = transitionSpec?.delay?.minimum ?? 0
  const delayDefault = transitionSpec?.delay?.default ?? 0

  const updateField = (key: "duration" | "delay", next: number | undefined) => {
    const merged: TransitionValue = { ...transitionValue }
    if (next === undefined) delete merged[key]
    else merged[key] = next
    onChange(Object.keys(merged).length > 0 ? merged : {})
  }

  return (
    <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-body-sm font-medium text-foreground">{t("Transition styling")}</div>
          {!enabled && (
            <div className="text-body-xs text-muted-foreground">
              {t("Default {{duration}}ms", { duration: durationDefault })}
            </div>
          )}
        </div>
        {enabled ? (
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={t("Disable transition")}
            title={t("Disable transition")}
            onClick={() => onChange(undefined)}
          >
            <IconMinus size={14} stroke={1.75} />
          </Button>
        ) : (
          <Button
            type="button"
            size="icon-xs"
            variant="outline"
            aria-label={t("Enable transition")}
            title={t("Enable transition")}
            onClick={() => onChange({ duration: durationDefault, delay: delayDefault })}
          >
            <IconPlus size={14} stroke={1.75} />
          </Button>
        )}
      </div>

      {enabled && (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="block text-body-sm text-muted-foreground">{t("Duration")} (ms)</span>
            <InputNumber
              aria-label={`${t("Duration")} · ${fieldName}`}
              min={durationMin}
              default={durationDefault}
              rangeStep={50}
              unit="ms"
              value={transitionValue?.duration}
              onChange={(next) => updateField("duration", next)}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="block text-body-sm text-muted-foreground">{t("Delay")} (ms)</span>
            <InputNumber
              aria-label={`${t("Delay")} · ${fieldName}`}
              min={delayMin}
              default={delayDefault}
              rangeStep={50}
              unit="ms"
              value={transitionValue?.delay}
              onChange={(next) => updateField("delay", next)}
            />
          </label>
        </div>
      )}
    </div>
  )
}
