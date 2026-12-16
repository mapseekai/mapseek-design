import * as React from "react"
import { IconChevronDown, IconMap2, IconWorld, type Icon as TablerIcon } from "@tabler/icons-react"
import { Button } from "../../components/button"
import { Popover, PopoverContent, PopoverTrigger } from "../../components/popover"
import { cn } from "../../lib/utils"
import { CrsPicker } from "../crs-picker"
import type {
  MapCoordinateStatusLabels,
  MapCoordinateStatusProps,
  MapCoordinateStatusReadout,
} from "./types"

const DEFAULT_LABELS: MapCoordinateStatusLabels = {
  switchCrs: "切换坐标参考系",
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

function formatProjected(value: number) {
  return `${value.toLocaleString(undefined, {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  })} m`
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
  const trigger = React.useRef<HTMLButtonElement>(null)
  const [open, setOpen] = React.useState(false)
  const labels = { ...DEFAULT_LABELS, ...labelsProp }
  const projected = isProjectedCrs(crs)
  const CrsIcon: TablerIcon = projected ? IconMap2 : IconWorld
  const displayReadouts =
    readouts ??
    buildReadouts({
      crs,
      center,
      zoom,
      scale,
      labels,
    })

  async function handleCrsChange(epsg: string) {
    setOpen(false)
    if (epsg === crs) return
    await onCrsChange?.(epsg)
  }

  return (
    <div
      data-slot="map-coordinate-status"
      className={cn(
        "flex h-7 items-stretch rounded-lg border border-border/80 bg-card/95 font-mono text-body-xs text-foreground shadow-xs",
        className,
      )}
    >
      <div className="flex items-center px-0.5">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <Button ref={trigger} variant="ghost" aria-label={`${crs} · ${labels.switchCrs}`} size="xs">
                <CrsIcon size={11} stroke={1.75} className="shrink-0" />
                {crs}
                <IconChevronDown size={10} data-icon="inline-end" className="opacity-70" />
              </Button>
            }
          />
          <PopoverContent finalFocus={trigger} padding="none" side="top" align="start" sideOffset={8} className="w-auto">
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
      {displayReadouts.map((item) => (
        <div
          key={item.key}
          className={cn(
            "flex items-center border-l border-border px-2 whitespace-nowrap",
            !readouts && item.key !== "zoom" && item.key !== "scale" && "hidden @xl:flex",
          )}
        >
          <span className="mr-1 text-body-xs tracking-label text-muted-foreground uppercase">
            {item.label}
          </span>
          {item.value}
        </div>
      ))}
    </div>
  )
}
