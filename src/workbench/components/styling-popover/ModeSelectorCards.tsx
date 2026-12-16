import { IconAdjustmentsHorizontal, IconZoomIn, IconTable, IconStack2, IconGradienter } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { cn } from "../../lib/utils"
import type { StyleModeId, SupportedStyleModes } from "../../../index"

type ModeSelectorCardsProps = {
  activeMode: StyleModeId
  supported: SupportedStyleModes
  onSelect(mode: StyleModeId): void
}

export function ModeSelectorCards({ activeMode, supported, onSelect }: ModeSelectorCardsProps) {
  const { t } = useTranslation()
  const choices = [
    { id: "fixed", icon: IconAdjustmentsHorizontal, enabled: true, label: t("Fixed value"), short: t("Fixed") },
    { id: "zoom", icon: IconZoomIn, enabled: supported.zoom, label: t("Zoom range styling"), short: t("Zoom level") },
    { id: "property", icon: IconTable, enabled: supported.property, label: t("Property styling"), short: t("Attribute") },
    { id: "zoom_property", icon: IconStack2, enabled: supported.zoomProperty, label: t("Zoom & Property styling"), short: t("Combined") },
    { id: "line_gradient", icon: IconGradienter, enabled: supported.lineGradient, label: t("Line gradient styling"), short: t("Gradient") },
  ] as const

  return (
    <fieldset  aria-label={t("Styling mode")} className="-mt-2 grid w-full shrink-0 auto-cols-fr grid-flow-col border-b border-border">
      {choices.filter(({ enabled }) => enabled).map(({ id, label, short, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-label={label}
          aria-pressed={activeMode === id}
          title={label}
          onClick={() => {
            if (activeMode !== id) onSelect(id)
          }}
          className={cn(
            "-mb-px flex h-9 min-w-0 cursor-pointer items-center justify-center gap-1 border-b-2 text-body-sm font-medium transition-colors focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring focus-visible:outline-none",
            activeMode === id
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:bg-primary/5 hover:text-primary",
          )}
        >
          <Icon aria-hidden="true" size={14} stroke={1.75} className="shrink-0" />
          <span className="truncate">{short}</span>
        </button>
      ))}
    </fieldset>
  )
}
