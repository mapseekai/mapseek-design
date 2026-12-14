import type { ReactNode } from "react"
import { IconCurrentLocation, IconHome, IconMinus, IconPlus } from "@tabler/icons-react"
import { Button } from "../../components/button"
import { cn } from "../../lib/utils"
import type { MapControlsProps } from "./types"

function MapControlButton({
  label,
  onClick,
  divider = false,
  children,
}: {
  label: string
  onClick: () => void
  divider?: boolean
  children: ReactNode
}) {
  return (
    <span
      data-slot="map-control-item"
      className={cn("group relative inline-flex", divider && "border-t border-border")}
    >
      <Button
        type="button"
        variant="subtle"
        size="icon"
        aria-label={label}
        onClick={onClick}
        className="size-8"
      >
        {children}
      </Button>
      <span
        role="tooltip"
        className="pointer-events-none absolute top-1/2 right-full z-50 mr-1.5 -translate-y-1/2 rounded-md whitespace-nowrap bg-foreground px-2 py-1 text-body-md text-background opacity-0 transition-opacity after:absolute after:top-1/2 after:-right-1 after:size-2 after:-translate-y-1/2 after:rotate-45 after:bg-foreground group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {label}
      </span>
    </span>
  )
}

/** Vertical zoom / locate / home cluster — a bottom-right map overlay. */
export function MapControls({
  onZoomIn,
  onZoomOut,
  onLocate,
  onHome,
  labels,
  className,
}: MapControlsProps) {
  return (
    <div className={cn("flex flex-col rounded-lg border border-border bg-card shadow-map-float", className)}>
      <MapControlButton label={labels.zoomIn} onClick={onZoomIn}>
        <IconPlus className="size-4" stroke={1.75} />
      </MapControlButton>
      <MapControlButton label={labels.zoomOut} onClick={onZoomOut} divider>
        <IconMinus className="size-4" stroke={1.75} />
      </MapControlButton>
      {onLocate && (
        <MapControlButton label={labels.locate} onClick={onLocate} divider>
          <IconCurrentLocation className="size-4" stroke={1.75} />
        </MapControlButton>
      )}
      {onHome && (
        <MapControlButton label={labels.home} onClick={onHome} divider>
          <IconHome className="size-4" stroke={1.75} />
        </MapControlButton>
      )}
    </div>
  )
}
