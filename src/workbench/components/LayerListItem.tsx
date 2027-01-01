import type { ListPosition } from "./LayerWindow"
import { isLayerHidden } from "../lib/layer-visibility"
import React from "react"
import { useTranslation } from "react-i18next"
import { cn } from "../lib/utils"
import { IconGripVertical, IconEye, IconEyeOff } from "@tabler/icons-react"
import { useDraggable } from "@dnd-kit/react"
import { Button } from "../ui/components/button"
import { ContextMenuTrigger } from "../ui/components/context-menu"
import { LayerActionsTrigger } from "./LayerActionsMenu"
import IconLayer from "./IconLayer"
import type { LayerSpecification } from "maplibre-gl"

type LayerSwatchProps = {
  paint?: LayerSpecification["paint"]
  type: string
}

function LayerSwatch({ paint, type }: LayerSwatchProps) {
  const properties: Record<string, unknown> = paint ?? {}
  const color = properties[type === "symbol" ? "text-color" : `${type}-color`]
  if (typeof color !== "string") {
    return <IconLayer className="size-4 shrink-0 text-muted-foreground" type={type} />
  }
  const stroke = properties["circle-stroke-color"]
  const dash = properties["line-dasharray"]
  return (
    <span
      aria-hidden="true"
      className="grid size-4 shrink-0 place-items-center text-(--swatch-color)"
      style={{ "--swatch-color": color } as React.CSSProperties}
    >
      {type === "symbol" ? (
        <span className="text-body-md-strong leading-none">T</span>
      ) : type === "circle" ? (
        <svg width="16" height="16">
          <circle cx="8" cy="8" r="5.5" fill="currentColor" stroke={typeof stroke === "string" ? stroke : "currentColor"} strokeWidth="2" />
        </svg>
      ) : type === "line" && Array.isArray(dash) && typeof dash[0] === "number" ? (
        <svg width="16" height="16">
          <path d="M1 12 15 4" stroke="currentColor" strokeWidth="3" strokeDasharray="4 2" />
        </svg>
      ) : (
        <span
          className={cn(
            "block size-3.5 rounded-sm border border-foreground/15 bg-current",
            type === "line" && "h-1 w-4 -rotate-30",
          )}
        />
      )}
    </span>
  )
}

type DraggableLabelProps = {
  layerId: string
  layerType: string
  paint?: LayerSpecification["paint"]
  isSelected: boolean
  onSelect(): void
  dragRef(node: Element | null): void
}

const DraggableLabel: React.FC<DraggableLabelProps> = (props) => {
  // The drag sensor owns aria-pressed and resets it when a row remounts.
  return (
    <button
      type="button"
      onClick={props.onSelect}
      className="flex min-w-0 flex-1 touch-none cursor-grab items-center gap-1.5 rounded-md py-0.5 text-body-md active:cursor-grabbing focus-visible:outline-none focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring/50"
      ref={props.dragRef}
      aria-current={props.isSelected}
    >
      <IconGripVertical aria-hidden className="size-3.5 shrink-0 text-muted-foreground/50 group-hover:text-primary" />
      <LayerSwatch paint={props.paint} type={props.layerType} />
      <span className="min-w-0 flex-1 truncate text-left font-sans" title={props.layerId}>
        {props.layerId}
      </span>
    </button>
  )
}

type LayerListItemProps = ListPosition & {
  folder?: string
  indent?: boolean
  position?: number
  id?: string
  layerIndex: number
  layerId: string
  layerType: string
  paint?: LayerSpecification["paint"]
  isSelected?: boolean
  hasError?: boolean
  visibility?: unknown
  onLayerSelect(index: number): void
  onLayerVisibilityToggle?(...args: unknown[]): unknown
}

const NOOP = () => {}

const LayerListItem = React.memo(
  React.forwardRef<HTMLLIElement, LayerListItemProps>((props, ref) => {
  const {
    isSelected = false,
    hasError = false,
    visibility = "visible",
    onLayerVisibilityToggle = NOOP,
  } = props

  const { t } = useTranslation()
  const { ref: dragRef, isDragSource } = useDraggable({
    id: props.layerId, data: { folder: props.folder },
  })
  const hidden = isLayerHidden(visibility)
  const visibilityLabel = hidden ? t("Show layer") : t("Hide layer")
  const VisibilityIcon = hidden ? IconEyeOff : IconEye

  return (
    <li
      ref={ref}
      aria-posinset={props["aria-posinset"]}
      aria-setsize={props["aria-setsize"]}
      data-position={props.position}
      data-layer-id={props.layerId}
      data-folder={props.folder}
      id={props.id}
      data-wd-key={"layer-list-item:" + props.layerId}
      className={cn(
        "group relative mx-1.5 flex shrink-0 items-center rounded-md border border-transparent bg-card pr-1 text-foreground transition-colors duration-150 select-none hover:border-border hover:bg-accent/50 hover:text-foreground",
        "h-8",
        props.indent && "ml-6",
        isDragSource && "opacity-40",
        hidden && "text-muted-foreground [&_button[aria-current]]:opacity-55",
        isSelected &&
          "border-primary/20 bg-selection-bg font-medium text-primary hover:bg-selection-bg hover:text-primary",
        hasError && "text-destructive",
      )}
    >
      <ContextMenuTrigger className="flex min-w-0 flex-1 items-center">
        <DraggableLabel
          layerId={props.layerId}
          layerType={props.layerType}
          paint={props.paint}
          isSelected={isSelected}
          onSelect={() => props.onLayerSelect(props.layerIndex)}
          dragRef={dragRef}
        />
        <div className="flex shrink-0 items-center">
          <span className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100">
            <LayerActionsTrigger rowId={props.layerId} />
          </span>
          <Button
            variant="subtle"
            size="icon-xs"
            aria-label={visibilityLabel}
            title={visibilityLabel}
            data-wd-key={"layer-list-item:" + props.layerId + ":toggle-visibility"}
            onClick={() => onLayerVisibilityToggle(props.layerIndex)}
          >
            <VisibilityIcon className="size-3.5" stroke={1.75} />
          </Button>
        </div>
      </ContextMenuTrigger>
    </li>
  )
  }),
)

export default LayerListItem
