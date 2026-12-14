import React from "react"
import { IconChevronRight } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { cn } from "../../lib/utils"
import type { StyleFieldSpec } from "../../../style-spec-types"
import type { StyleModeId, SupportedStyleModes } from "../../../index"

type ModeSelectorCardsProps = {
  activeMode: StyleModeId
  fieldSpec: StyleFieldSpec | undefined
  supported: SupportedStyleModes
  onSelect(mode: StyleModeId): void
}

function ZoomThumb({ isColor }: { isColor: boolean }) {
  return (
    <div className="flex h-12 w-full flex-col justify-center px-1">
      {isColor ? (
        <div className="bg-ramp-warm relative h-5 w-full">
          <span className="border-dot absolute top-1/2 left-1 size-2 -translate-y-1/2 border-white shadow-xs" />
          <span className="border-dot absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 border-white shadow-xs" />
          <span className="border-dot absolute top-1/2 right-1 size-2 -translate-y-1/2 border-white shadow-xs" />
        </div>
      ) : (
        <svg viewBox="0 0 80 24" className="h-6 w-full overflow-visible" aria-hidden="true">
          <path
            d="M4 20 C 26 19, 46 11, 76 4"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="4" cy="20" r="2.5" fill="var(--card)" stroke="var(--primary)" strokeWidth="1.5" />
          <circle cx="40" cy="13" r="2.5" fill="var(--card)" stroke="var(--primary)" strokeWidth="1.5" />
          <circle cx="76" cy="4" r="2.5" fill="var(--card)" stroke="var(--primary)" strokeWidth="1.5" />
        </svg>
      )}
      <div className="mt-1 flex justify-between font-mono text-micro leading-none text-muted-foreground">
        <span>0</span>
        <span>22</span>
      </div>
    </div>
  )
}

function PropertyThumb({ isColor }: { isColor: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="flex h-12 w-full flex-col justify-center px-1">
      {isColor ? (
        <div className="bg-ramp-warm relative h-5 w-full">
          <span className="border-dot absolute top-1/2 left-1 size-2 -translate-y-1/2 border-white shadow-xs" />
          <span className="border-dot absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 border-white shadow-xs" />
          <span className="border-dot absolute top-1/2 right-1 size-2 -translate-y-1/2 border-white shadow-xs" />
        </div>
      ) : (
        <div className="flex h-6 items-end justify-around gap-1 px-1">
          <span className="h-2 w-2.5 bg-primary/40" />
          <span className="h-3.5 w-2.5 bg-primary/70" />
          <span className="h-5 w-2.5 bg-primary" />
        </div>
      )}
      <div className="mt-1 flex justify-between text-micro leading-none text-muted-foreground">
        <span>{t("Min")}</span>
        <span>{t("Max")}</span>
      </div>
    </div>
  )
}

function ComboThumb({ isColor }: { isColor: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="flex h-12 w-full flex-col justify-center px-1">
      <div className="flex items-stretch gap-1">
        <span className="writing-vertical-rl flex items-center text-micro leading-none text-muted-foreground">
          {t("Zoom")}
        </span>
        <div className="flex flex-1 flex-col gap-0.5">
          {isColor ? (
            <div className="bg-ramp-combo h-7 w-full border border-border/50" />
          ) : (
            <div className="grid h-7 w-full grid-cols-3 grid-rows-3 place-items-center border border-border/60 bg-muted/40 p-0.5">
              {[0.3, 0.5, 0.7, 0.45, 0.7, 0.9, 0.65, 0.85, 1].map((opacity, i) => (
                <span
                  key={i}
                  className="size-1.5 bg-primary opacity-(--dot-opacity)"
                  style={{ "--dot-opacity": String(opacity) } as React.CSSProperties}
                />
              ))}
            </div>
          )}
          <div className="h-px w-full bg-border" />
        </div>
      </div>
      <div className="mt-0.5 pl-2.5 text-center text-micro leading-none text-muted-foreground">
        {t("Attr")}
      </div>
    </div>
  )
}

function LineGradientThumb() {
  return (
    <div className="flex h-12 w-full flex-col justify-center px-1">
      <div className="bg-ramp-cool relative h-5 w-full">
        <span className="border-dot absolute top-1/2 left-1 size-2 -translate-y-1/2 border-white shadow-xs" />
        <span className="border-dot absolute top-1/2 right-1 size-2 -translate-y-1/2 border-white shadow-xs" />
      </div>
      <div className="mt-1 flex justify-between font-mono text-micro leading-none text-muted-foreground">
        <span>0%</span>
        <span>100%</span>
      </div>
    </div>
  )
}

export const ModeSelectorCards: React.FC<ModeSelectorCardsProps> = ({
  activeMode,
  fieldSpec,
  supported,
  onSelect,
}) => {
  const { t } = useTranslation()
  const isColor = fieldSpec?.type === "color"

  const choices = [
    {
      id: "zoom",
      enabled: supported.zoom,
      label: t("Zoom range styling"),
      hint: t("Change the value as you zoom in."),
      preview: <ZoomThumb isColor={isColor} />,
    },
    {
      id: "property",
      enabled: supported.property,
      label: t("Property styling"),
      hint: t("Use a feature attribute, such as road type."),
      preview: <PropertyThumb isColor={isColor} />,
    },
    {
      id: "zoom_property",
      enabled: supported.zoomProperty,
      label: t("Zoom & Property styling"),
      hint: t("Set zoom rules for each attribute value."),
      preview: <ComboThumb isColor={isColor} />,
    },
    {
      id: "line_gradient",
      enabled: supported.lineGradient,
      label: t("Line gradient styling"),
      hint: t("Blend colors along the length of the line."),
      preview: <LineGradientThumb />,
    },
  ] as const

  const modes = choices.filter((choice) => choice.enabled)
  if (!modes.length) return null
  const editing = modes.some((choice) => choice.id === activeMode)
  return (
    <div className={editing ? "flex flex-wrap gap-1" : "flex flex-col gap-1.5"}>
      {modes.map(({ id, label, preview, hint }) => {
        const selected = activeMode === id
        return (
          <button
            key={id}
            type="button"
            aria-pressed={selected}
            title={editing ? hint : undefined}
            onClick={() => {
              if (!selected) onSelect(id)
            }}
            className={cn(
              "flex min-w-0 cursor-pointer items-center gap-2 rounded-md border text-left text-body-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              editing ? "px-2 py-1" : "w-full px-2.5 py-1.5",
              selected
                ? "border-primary/25 bg-selection-bg text-primary"
                : "border-border bg-card hover:border-primary/35 hover:bg-muted",
            )}
          >
            {!editing && <span className="w-16 shrink-0" aria-hidden="true">{preview}</span>}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-medium">{label}</span>
              {!editing && <span className="leading-snug text-muted-foreground">{hint}</span>}
            </span>
            {!editing && <IconChevronRight size={14} className="shrink-0 text-muted-foreground" />}
          </button>
        )
      })}
    </div>
  )
}
