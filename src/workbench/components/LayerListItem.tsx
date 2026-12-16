import { isLayerHidden } from "../lib/layer-visibility"
import React from "react"
import { cn } from "../lib/utils"
import { IconFolder, IconFolderMinus, IconCopy, IconDots, IconEye, IconEyeOff, IconTrash } from "@tabler/icons-react"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Button } from "../ui/components/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "../ui/components/context-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger,
} from "../ui/components/dropdown-menu"

import IconLayer from "./IconLayer"
import type { LayerSpecification } from "maplibre-gl"

const ICON_SIZE = 14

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
  layerName?: string | null
  layerType: string
  paint?: LayerSpecification["paint"]
  isSelected: boolean
  onSelect(): void
  dragAttributes?: React.HTMLAttributes<HTMLElement>
  dragListeners?: React.HTMLAttributes<HTMLElement>
}

const DraggableLabel: React.FC<DraggableLabelProps> = (props) => {
  const { dragAttributes, dragListeners } = props
  const {
    role: _dragRole,
    tabIndex: _dragTabIndex,
    "aria-describedby": _dragAriaDescribedBy,
    ...safeDragAttributes
  } = dragAttributes ?? {}

  return (
    <button
      type="button"
      aria-pressed={props.isSelected}
      onClick={props.onSelect}
      className="flex min-w-0 flex-1 cursor-grab items-center gap-2 py-0.5 pl-2 text-body-md active:cursor-grabbing focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      {...safeDragAttributes}
      {...dragListeners}
    >
      <LayerSwatch paint={props.paint} type={props.layerType} />
      {props.layerName ? (
        <span className="flex min-w-0 flex-1 flex-col text-left">
          <span className="truncate font-sans leading-4">{props.layerName}</span>
          <span className="truncate font-mono text-body-xs leading-4 text-muted-foreground">
            {props.layerId}
          </span>
        </span>
      ) : (
        <span className="min-w-0 flex-1 truncate text-left font-sans">{props.layerId}</span>
      )}
    </button>
  )
}

type LayerListItemProps = {
  folders?: string[]
  folder?: string
  indent?: boolean
  onFile?: (index: number, name?: string) => void
  id?: string
  layerIndex: number
  layerId: string
  /** 可读名称，见 lib/layer-names */
  layerName?: string | null
  layerType: string
  paint?: LayerSpecification["paint"]
  isSelected?: boolean
  hasError?: boolean
  visibility?: unknown
  onLayerSelect(index: number): void
  onLayerCopy?(...args: unknown[]): unknown
  onLayerDestroy?(...args: unknown[]): unknown
  onLayerVisibilityToggle?(...args: unknown[]): unknown
}

const NOOP = () => {}

const LayerListItem = React.memo(
  React.forwardRef<HTMLLIElement, LayerListItemProps>((props, ref) => {
  const {
    isSelected = false,
    hasError = false,
    visibility = "visible",
    onLayerCopy = NOOP,
    onLayerDestroy = NOOP,
    onLayerVisibilityToggle = NOOP,
  } = props

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.layerId,
  })

  const style = {
    "--sortable-transform": CSS.Transform.toString(transform) ?? undefined,
    "--sortable-transition": transition,
  } as React.CSSProperties

  const hidden = isLayerHidden(visibility)
  const visibilityLabel = hidden ? "显示图层" : "隐藏图层"
  const VisibilityIcon = hidden ? IconEyeOff : IconEye
  const refObject = ref as React.MutableRefObject<HTMLLIElement | null> | null

  const copyLayer = () => onLayerCopy(props.layerIndex)
  const destroyLayer = () => onLayerDestroy(props.layerIndex)

  return (
    <li
      ref={(node) => {
        setNodeRef(node)
        if (refObject) {
          refObject.current = node
        }
      }}
      style={style}
      id={props.id}
      data-wd-key={"layer-list-item:" + props.layerId}
      title={props.layerName ? props.layerId : undefined}
      className={cn(
        "sortable-item group relative mx-1.5 flex shrink-0 items-center rounded-md border border-transparent bg-card pr-1 text-foreground transition-colors duration-150 select-none hover:border-border hover:bg-accent/50 hover:text-foreground",
        props.layerName ? "h-10" : "h-8",
        props.indent && "ml-6",
        isDragging && "opacity-50",
        hidden && "text-muted-foreground [&_button[aria-pressed]]:opacity-55",
        isSelected &&
          "border-primary/20 bg-selection-bg font-medium text-primary hover:bg-selection-bg hover:text-primary",
        hasError && "text-destructive",
      )}
    >
      <ContextMenu>
        <ContextMenuTrigger className="flex min-w-0 flex-1 items-center">
          <DraggableLabel
            layerId={props.layerId}
            layerName={props.layerName}
            layerType={props.layerType}
            paint={props.paint}
            isSelected={isSelected}
            onSelect={() => props.onLayerSelect(props.layerIndex)}
            dragAttributes={attributes}
            dragListeners={listeners}
          />
          <div className="flex shrink-0 items-center">
            <span className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="更多图层操作"
                      data-wd-key={"layer-list-item:" + props.layerId + ":more"}
                    />
                  }
                >
                  <IconDots size={ICON_SIZE} stroke={1.75} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-33">
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      data-wd-key={"layer-list-item:" + props.layerId + ":copy"}
                      onClick={copyLayer}
                    >
                      <IconCopy size={ICON_SIZE} stroke={1.75} />
                      复制图层
                    </DropdownMenuItem>
                    {props.folders?.some(name => name !== props.folder) && (
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger><IconFolder />移入分组</DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                          {props.folders.filter(name => name !== props.folder).map(name => (
                            <DropdownMenuItem key={name} onClick={() => props.onFile?.(props.layerIndex, name)}>
                              <span className="max-w-48 truncate">{name}</span>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                    )}
                    {props.folder && (
                      <DropdownMenuItem onClick={() => props.onFile?.(props.layerIndex)}>
                        <IconFolderMinus />移出分组
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      data-wd-key={"layer-list-item:" + props.layerId + ":delete"}
                      onClick={destroyLayer}
                    >
                      <IconTrash size={ICON_SIZE} stroke={1.75} />
                      删除图层
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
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
        <ContextMenuContent className="min-w-33">
          <ContextMenuGroup>
            <ContextMenuItem onClick={copyLayer}>
              <IconCopy size={ICON_SIZE} stroke={1.75} />
              复制图层
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive" onClick={destroyLayer}>
              <IconTrash size={ICON_SIZE} stroke={1.75} />
              删除图层
            </ContextMenuItem>
          </ContextMenuGroup>
        </ContextMenuContent>
      </ContextMenu>
    </li>
  )
  }),
)

export default LayerListItem
