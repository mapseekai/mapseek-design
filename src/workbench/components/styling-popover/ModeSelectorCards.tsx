import React from "react"
import { useTranslation } from "react-i18next"
import { cn } from "../../lib/utils"
import type { StyleModeId, SupportedStyleModes } from "../../../index"

type ModeSelectorCardsProps = {
  activeMode: StyleModeId
  fieldSpec: any
  supported: SupportedStyleModes
  onSelect(mode: StyleModeId): void
}

function ZoomThumb({ isColor }: { isColor: boolean }) {
  return (
    <div className="flex h-12 w-full flex-col justify-center px-1">
      {isColor ? (
        <div className="relative h-5 w-full bg-gradient-to-r from-[#FDE68A] via-[#F472B6] to-[#6D28D9]">
          <span className="absolute top-1/2 left-1 size-2 -translate-y-1/2 rounded-full border-[1.5px] border-white shadow-xs" />
          <span className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-white shadow-xs" />
          <span className="absolute top-1/2 right-1 size-2 -translate-y-1/2 rounded-full border-[1.5px] border-white shadow-xs" />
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
      <div className="mt-1 flex justify-between font-mono text-[9px] leading-none text-muted-foreground">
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
        <div className="relative h-5 w-full bg-gradient-to-r from-[#FDE68A] via-[#F472B6] to-[#6D28D9]">
          <span className="absolute top-1/2 left-1 size-2 -translate-y-1/2 rounded-full border-[1.5px] border-white shadow-xs" />
          <span className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-white shadow-xs" />
          <span className="absolute top-1/2 right-1 size-2 -translate-y-1/2 rounded-full border-[1.5px] border-white shadow-xs" />
        </div>
      ) : (
        <div className="flex h-6 items-end justify-around gap-1 px-1">
          <span className="h-2 w-2.5 bg-primary/40" />
          <span className="h-3.5 w-2.5 bg-primary/70" />
          <span className="h-5 w-2.5 bg-primary" />
        </div>
      )}
      <div className="mt-1 flex justify-between text-[9px] leading-none text-muted-foreground">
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
        <span className="flex items-center text-[8px] leading-none text-muted-foreground [writing-mode:vertical-rl]">
          {t("Zoom")}
        </span>
        <div className="flex-1 space-y-0.5">
          {isColor ? (
            <div
              className="h-7 w-full border border-border/50"
              style={{
                background:
                  "linear-gradient(135deg, #FDE68A 0%, #FB923C 35%, #E879F9 65%, #4C1D95 100%)",
              }}
            />
          ) : (
            <div className="grid h-7 w-full grid-cols-3 grid-rows-3 place-items-center border border-border/60 bg-muted/40 p-0.5">
              {[0.3, 0.5, 0.7, 0.45, 0.7, 0.9, 0.65, 0.85, 1].map((opacity, i) => (
                <span
                  key={i}
                  className="size-1.5 rounded-full bg-primary"
                  style={{ opacity }}
                />
              ))}
            </div>
          )}
          <div className="h-px w-full bg-border" />
        </div>
      </div>
      <div className="mt-0.5 pl-2.5 text-center text-[9px] leading-none text-muted-foreground">
        {t("Attr")}
      </div>
    </div>
  )
}

function LineGradientThumb() {
  return (
    <div className="flex h-12 w-full flex-col justify-center px-1">
      <div className="relative h-5 w-full bg-gradient-to-r from-[#2563EB] via-[#22C55E] to-[#EAB308]">
        <span className="absolute top-1/2 left-1 size-2 -translate-y-1/2 rounded-full border-[1.5px] border-white shadow-xs" />
        <span className="absolute top-1/2 right-1 size-2 -translate-y-1/2 rounded-full border-[1.5px] border-white shadow-xs" />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[9px] leading-none text-muted-foreground">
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

  const cards: Array<{
    id: StyleModeId
    label: string
    thumb: React.ReactNode
  }> = [
    ...(supported.zoom
      ? [{ id: "zoom" as const, label: t("Zoom range styling"), thumb: <ZoomThumb isColor={isColor} /> }]
      : []),
    ...(supported.property
      ? [
          {
            id: "property" as const,
            label: t("Property styling"),
            thumb: <PropertyThumb isColor={isColor} />,
          },
        ]
      : []),
    ...(supported.zoomProperty
      ? [
          {
            id: "zoom_property" as const,
            label: t("Zoom & Property styling"),
            thumb: <ComboThumb isColor={isColor} />,
          },
        ]
      : []),
    ...(supported.lineGradient
      ? [
          {
            id: "line_gradient" as const,
            label: t("Line gradient styling"),
            thumb: <LineGradientThumb />,
          },
        ]
      : []),
  ]

  if (cards.length === 0) return null

  return (
    <div
      className={cn(
        "grid gap-2",
        cards.length === 1
          ? "grid-cols-1"
          : cards.length === 2
            ? "grid-cols-2"
            : "grid-cols-3",
      )}
    >
      {cards.map((card) => {
        const selected = activeMode === card.id
        return (
          <button
            key={card.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(card.id)}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-between gap-1.5 border p-2 text-center transition-all",
              "focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
              selected
                ? "border-primary bg-selection-bg/50 ring-1 ring-primary/15"
                : "border-border bg-card hover:border-border-strong hover:bg-muted/35",
            )}
          >
            {card.thumb}
            <span
              className={cn(
                "text-body-sm leading-tight",
                selected ? "font-semibold text-foreground" : "font-medium text-muted-foreground",
              )}
            >
              {card.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
