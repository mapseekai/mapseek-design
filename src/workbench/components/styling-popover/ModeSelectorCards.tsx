import { IconAdjustmentsHorizontal, IconZoomIn, IconTable, IconStack2, IconGradienter } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { ToggleGroup, ToggleGroupItem } from "../../ui/components/toggle-group"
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
  const modes = choices.filter(({ enabled }) => enabled)

  return (
    <ToggleGroup
      aria-label={t("Styling mode")}
      className="-mt-1 w-full shrink-0"
      variant="default"
      size={modes.length >= 3 ? "tile" : "sm"}
      spacing={1}
      value={activeMode === "expression" ? [] : [activeMode]}
      onValueChange={([next]) => {
        const mode = modes.find(({ id }) => id === next)
        if (mode && mode.id !== activeMode) onSelect(mode.id)
      }}
    >
      {modes.map(({ id, label, short, icon: Icon }) => (
        <ToggleGroupItem
          key={id}
          value={id}
          aria-label={label}
          title={label}
          className="min-w-0 flex-1"
        >
          <Icon aria-hidden="true" stroke={1.75} />
          <span className="max-w-full truncate">{short}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
