"use client"

import { IconChevronDown, IconMap2, IconWorld, type Icon as TablerIcon } from "@tabler/icons-react"
import * as React from "react"
import { useTranslation } from "react-i18next"
import { CrsPicker } from "../crs-picker"
import { Button } from "../../components/button"
import { Popover, PopoverContent, PopoverTrigger } from "../../components/popover"
import { Tag } from "../../components/tag"
import { resolveLabels } from "../../lib/mapseek-labels"
import { cn } from "../../lib/utils"
import type {
  MapCoordinateStatusLabels,
  MapCoordinateStatusProps,
  MapCoordinateStatusReadout,
} from "./types"

const DEFAULT_LABELS: MapCoordinateStatusLabels = {
  switchCrs: "Switch coordinate reference system",
  longitude: "LON",
  latitude: "LAT",
  x: "X",
  y: "Y",
  zoom: "Z",
  scale: "S",
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function isProjectedCrs(crs: string) {
  const normalized = crs.trim().toLowerCase()
  return (
    normalized === "epsg:3857" ||
    normalized === "epsg:900913" ||
    normalized === "epsg:102100" ||
    normalized.includes("mercator")
  )
}

function formatDegree(value: number, positive: string, negative: string) {
  const suffix = value < 0 ? negative : positive
  return `${Math.abs(value).toFixed(4)}° ${suffix}`
}

const projectedMeters = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
})

function formatProjected(value: number) {
  return `${projectedMeters.format(value)} m`
}

function formatLevel(zoom?: number | null, scale?: number | null) {
  if (isFiniteNumber(zoom)) {
    return zoom % 1 === 0 ? String(zoom) : zoom.toFixed(2)
  }
  if (isFiniteNumber(scale)) {
    return scale.toLocaleString(undefined, { maximumFractionDigits: 0 })
  }
  return "—"
}

function buildReadouts({
  crs,
  center,
  zoom,
  scale,
  labels,
}: {
  crs: string
  center?: [number, number] | null
  zoom?: number | null
  scale?: number | null
  labels: MapCoordinateStatusLabels
}): MapCoordinateStatusReadout[] {
  const projected = isProjectedCrs(crs)
  const [x, y] = center ?? []
  const xValue = isFiniteNumber(x)
    ? projected
      ? formatProjected(x)
      : formatDegree(x, "E", "W")
    : "—"
  const yValue = isFiniteNumber(y)
    ? projected
      ? formatProjected(y)
      : formatDegree(y, "N", "S")
    : "—"

  return [
    {
      key: projected ? "y" : "lat",
      label: projected ? labels.y : labels.latitude,
      value: yValue,
    },
    {
      key: projected ? "x" : "lon",
      label: projected ? labels.x : labels.longitude,
      value: xValue,
    },
    {
      key: isFiniteNumber(zoom) ? "zoom" : "scale",
      label: isFiniteNumber(zoom) ? labels.zoom : labels.scale,
      value: formatLevel(zoom, scale),
    },
  ]
}

type CrsSwitcherProps = Pick<MapCoordinateStatusProps,
  "crs" | "onCrsChange" | "allowedEpsgs" | "extraItems" | "pickerClassName"
> & { switchLabel: string }

const CrsSwitcher = React.memo(function CrsSwitcher({
  crs, switchLabel, onCrsChange, allowedEpsgs, extraItems, pickerClassName,
}: CrsSwitcherProps) {
  const trigger = React.useRef<HTMLButtonElement>(null)
  const [open, setOpen] = React.useState(false)
  const projected = isProjectedCrs(crs)
  const CrsIcon: TablerIcon = projected ? IconMap2 : IconWorld

  async function handleCrsChange(epsg: string) {
    setOpen(false)
    if (epsg === crs) return
    await onCrsChange?.(epsg)
  }

  return (
    <div className="flex min-h-7 items-center px-1.5 sm:min-h-0">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              ref={trigger}
              variant="plain"
              size="content"
              aria-label={`${crs} · ${switchLabel}`}
              className="h-auto"
            >
              <Tag>
                <CrsIcon aria-hidden data-icon="inline-start" />
                {crs}
                <IconChevronDown aria-hidden data-icon="inline-end" />
              </Tag>
            </Button>
          }
        />
        <PopoverContent
          finalFocus={trigger}
          variant="bare"
          side="top"
          align="start"
          sideOffset={8}
          className="w-auto"
          positionMethod="fixed"
        >
          <CrsPicker
            value={crs}
            allowedEpsgs={allowedEpsgs}
            extraItems={extraItems}
            className={cn("border-0", pickerClassName)}
            onChange={handleCrsChange}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
})

/**
 * Floating CRS switcher + coordinate readout for map editors.
 * Data is controlled by the caller; this component only owns popover state.
 */
export function MapCoordinateStatus({
  crs,
  center,
  zoom,
  scale,
  readouts,
  onCrsChange,
  allowedEpsgs,
  extraItems,
  labels: labelsProp,
  className,
  pickerClassName,
}: MapCoordinateStatusProps) {
  const { t } = useTranslation()
  const labels = resolveLabels(
    { ...DEFAULT_LABELS, switchCrs: t(DEFAULT_LABELS.switchCrs) },
    labelsProp,
  )
  const displayReadouts =
    readouts ??
    buildReadouts({
      crs,
      center,
      zoom,
      scale,
      labels,
    })

  return (
    <div
      data-slot="map-coordinate-status"
      className={cn(
        "flex h-auto max-w-full flex-wrap items-stretch overflow-hidden rounded-md border border-border bg-card font-mono text-body-sm-medium text-foreground sm:h-7 sm:flex-nowrap",
        className,
      )}
    >
      <CrsSwitcher
        crs={crs}
        switchLabel={labels.switchCrs}
        onCrsChange={onCrsChange}
        allowedEpsgs={allowedEpsgs}
        extraItems={extraItems}
        pickerClassName={pickerClassName}
      />
      {displayReadouts.map((item) => (
        <div
          key={item.key}
          className={cn(
            "flex min-h-7 items-center border-l border-border px-1.5 whitespace-nowrap sm:min-h-0 sm:px-2.5",
            !readouts && item.key !== "zoom" && item.key !== "scale" && "hidden @xl:flex",
          )}
        >
          <span className="mr-1.5 text-label-md text-muted-foreground uppercase">{item.label}</span>
          <span className="tnum">{item.value}</span>
        </div>
      ))}
    </div>
  )
}
