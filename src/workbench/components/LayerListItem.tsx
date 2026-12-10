import { isLayerHidden } from "../lib/layer-visibility"
import React from "react"
import { cn } from "../lib/utils"
import { IconCopy, IconDots, IconEye, IconEyeOff, IconTrash } from "@tabler/icons-react"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Button } from "../ui/components/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "../ui/components/context-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/components/dropdown-menu"
import { IconButton } from "../ui/components/icon-button"

import IconLayer from "./IconLayer"

const ICON_SIZE = 14

type DraggableLabelProps = {
  layerId: string
  layerName?: string | null
  layerType: string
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      props.onSelect()
    }
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={props.isSelected}
      onClick={props.onSelect}
      onKeyDown={handleKeyDown}
      className="flex min-w-0 flex-1 cursor-grab items-center gap-2 py-0.5 pl-2 text-body-md active:cursor-grabbing focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      {...safeDragAttributes}
      {...dragListeners}
    >
      <IconLayer
        className="shrink-0 text-muted-foreground"
        type={props.layerType}
        style={{ width: 14, height: 14 }}
      />
      {props.layerName ? (
        <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-left">
          <span className="min-w-0 shrink truncate font-sans">{props.layerName}</span>
          <span className="min-w-0 flex-1 truncate font-mono text-body-sm text-muted-foreground">
            {props.layerId}
          </span>
        </span>
      ) : (
        <span className="min-w-0 flex-1 truncate text-left font-mono">{props.layerId}</span>
      )}
    </div>
  )
}

type IconActionProps = {
  action: string
  onClick(...args: unknown[]): unknown
  wdKey?: string
  className?: string
}

const IconAction: React.FC<IconActionProps> = (props) => {
  const label = (() => {
    switch (props.action) {
      case "duplicate":
        return "复制图层"
      case "show":
        return "显示图层"
      case "hide":
        return "隐藏图层"
      case "delete":
        return "删除图层"
      default:
        return props.action
    }
  })()

  const renderIcon = () => {
    switch (props.action) {
      case "duplicate":
        return <IconCopy size={ICON_SIZE} stroke={1.75} />
      case "show":
        return <IconEye size={ICON_SIZE} stroke={1.75} />
      case "hide":
        return <IconEyeOff size={ICON_SIZE} stroke={1.75} />
      case "delete":
        return <IconTrash size={ICON_SIZE} stroke={1.75} />
      default:
        return null
    }
  }

  return (
    <span className={props.className}>
      <Button
        variant={props.action === "delete" ? "destructive-ghost" : "ghost"}
        size="icon-xs"
        aria-label={label}
        title={label}
        data-wd-key={props.wdKey}
        onClick={props.onClick as React.MouseEventHandler<HTMLButtonElement>}
      >
        {renderIcon()}
      </Button>
    </span>
  )
}

type LayerListItemProps = {
  id?: string
  layerIndex: number
  layerId: string
  /** 可读名称，见 lib/layer-names */
  layerName?: string | null
  layerType: string
  isSelected?: boolean
  visibility?: unknown
  className?: string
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
    visibility = "visible",
    onLayerCopy = NOOP,
    onLayerDestroy = NOOP,
    onLayerVisibilityToggle = NOOP,
    className,
  } = props

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.layerId,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  const visibilityAction = isLayerHidden(visibility) ? "hide" : "show"
  const refObject = ref as React.MutableRefObject<HTMLLIElement | null> | null

  const copyLayer = () => onLayerCopy!(props.layerIndex)
  const destroyLayer = () => onLayerDestroy!(props.layerIndex)

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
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
              "group relative mx-1 flex h-8 items-center border border-transparent bg-card pr-1 text-muted-foreground transition-colors duration-150 select-none hover:border-border hover:bg-accent/50 hover:text-foreground",
              isSelected &&
                "border-primary/20 bg-selection-bg text-primary hover:bg-selection-bg hover:text-primary",
              className,
            )}
          />
        }
      >
        <DraggableLabel
          layerId={props.layerId}
          layerName={props.layerName}
          layerType={props.layerType}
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
                  <IconButton
                    size="xs"
                    aria-label="更多图层操作"
                    data-wd-key={"layer-list-item:" + props.layerId + ":more"}
                  />
                }
              >
                <IconDots size={ICON_SIZE} stroke={1.75} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[132px]">
                <DropdownMenuItem
                  data-wd-key={"layer-list-item:" + props.layerId + ":copy"}
                  onClick={copyLayer}
                >
                  <IconCopy size={ICON_SIZE} stroke={1.75} />
                  复制图层
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  data-wd-key={"layer-list-item:" + props.layerId + ":delete"}
                  onClick={destroyLayer}
                >
                  <IconTrash size={ICON_SIZE} stroke={1.75} />
                  删除图层
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
          <IconAction
            wdKey={"layer-list-item:" + props.layerId + ":toggle-visibility"}
            action={visibilityAction}
            onClick={() => onLayerVisibilityToggle!(props.layerIndex)}
          />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-[132px]">
        <ContextMenuItem onClick={copyLayer}>
          <IconCopy size={ICON_SIZE} stroke={1.75} />
          复制图层
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onClick={destroyLayer}>
          <IconTrash size={ICON_SIZE} stroke={1.75} />
          删除图层
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
  }),
)

export default LayerListItem
