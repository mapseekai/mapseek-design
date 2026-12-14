import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconGripVertical,
  IconMinus,
  IconSparkles,
} from "@tabler/icons-react"
import { cn } from "../lib/utils"
import { Button } from "./button"
import { Badge } from "./badge"

type Props = {
  title: string
  className?: string
  open: boolean
  onOpenChange(open: boolean): void
  status?: string
  description?: string
  actions?: ReactNode
  children: ReactNode
}

/** A non-modal window: minimizing preserves the mounted conversation and running task. */
export function FloatingAssistant({
  title,
  open,
  onOpenChange,
  status,
  description,
  actions,
  children,
  className,
}: Props) {
  const [large, setLarge] = useState(false)
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null)
  const panel = useRef<HTMLElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const previousOpen = useRef(open)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)

  function move(x: number, y: number) {
    const rect = panel.current?.getBoundingClientRect()
    if (!rect) return
    setPosition({
      x: Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)),
      y: Math.max(56, Math.min(y, window.innerHeight - rect.height - 8)),
    })
  }
  useEffect(() => {
    // Return to the safe corner on viewport changes, including mobile rotation.
    const resize = () => setPosition(null)
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") {
        event.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener("resize", resize)
    window.addEventListener("keydown", shortcut)
    return () => {
      window.removeEventListener("resize", resize)
      window.removeEventListener("keydown", shortcut)
    }
  }, [open, onOpenChange])
  useEffect(() => {
    if (previousOpen.current === open) return
    previousOpen.current = open
    setPosition(null)
    if (open) panel.current?.querySelector<HTMLTextAreaElement>("textarea:not(:disabled)")?.focus()
    else launcher.current?.focus()
  }, [open])

  return (
    <section
      ref={panel}
      role={open ? "dialog" : "region"}
      aria-label={title}
      aria-modal={open ? false : undefined}
      className={cn(
        "fixed right-4 bottom-4 z-40 flex flex-col overflow-hidden border border-border-strong bg-background text-foreground shadow-lg",
        open
          ? large
            ? "h-assistant-max w-assistant-max"
            : "h-assistant-compact w-assistant-compact"
          : "w-assistant-min",
        position && "top-(--assistant-y) left-(--assistant-x) right-auto bottom-auto",
        className,
      )}
      style={
        position
          ? ({
              "--assistant-x": `${position.x}px`,
              "--assistant-y": `${position.y}px`,
            } as React.CSSProperties)
          : undefined
      }
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.stopPropagation()
          onOpenChange(false)
        }
      }}
    >
      <div
        className={cn(
          "flex shrink-0 items-center gap-1 bg-card px-2",
          open && description ? "min-h-14 py-2" : "h-10",
        )}
      >
        <span
          role="button"
          tabIndex={0}
          aria-label={`移动${title}`}
          title="拖动移动，方向键微调"
          className="flex h-8 w-5 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground focus-visible:outline focus-visible:outline-ring active:cursor-grabbing"
          onPointerDown={(event) => {
            if (event.button !== 0 || !panel.current) return
            const rect = panel.current.getBoundingClientRect()
            drag.current = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top }
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => {
            if (drag.current)
              move(
                drag.current.left + event.clientX - drag.current.x,
                drag.current.top + event.clientY - drag.current.y,
              )
          }}
          onPointerUp={() => {
            drag.current = null
          }}
          onPointerCancel={() => {
            drag.current = null
          }}
          onKeyDown={(event) => {
            const delta: Record<string, [number, number]> = {
              ArrowLeft: [-20, 0],
              ArrowRight: [20, 0],
              ArrowUp: [0, -20],
              ArrowDown: [0, 20],
            }
            const step = delta[event.key]
            if (!step || !panel.current) return
            event.preventDefault()
            const rect = panel.current.getBoundingClientRect()
            move(rect.left + step[0], rect.top + step[1])
          }}
        >
          <IconGripVertical size={14} stroke={1.75} />
        </span>
        <Button
          ref={launcher}
          variant="ghost"
          size="sm"
          className={cn("min-w-0 flex-1 justify-start gap-2", open && description && "h-auto py-1")}
          aria-label={`展开${title}`}
          title="⌘ / Ctrl J"
          aria-expanded={open}
          onClick={() => onOpenChange(true)}
        >
          <IconSparkles data-icon="inline-start" stroke={1.75} />
          <span className="flex min-w-0 flex-col items-start gap-1 text-start">
            <span className="truncate">{title}</span>
            {open && description && (
              <span className="max-w-full truncate text-body-sm font-normal text-muted-foreground">
                {description}
              </span>
            )}
          </span>
        </Button>
        {!open && status && (
          <Badge variant="secondary" className="shrink-0" title={status}>
            {status.startsWith("等待确认") ? "待确认" : "进行中"}
          </Badge>
        )}
        {open && (
          <>
            {actions}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={large ? "还原窗口大小" : "放大窗口"}
              onClick={() => {
                setLarge(!large)
                setPosition(null)
              }}
            >
              {large ? <IconArrowsMinimize size={14} /> : <IconArrowsMaximize size={14} />}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`收起${title}`}
              onClick={() => onOpenChange(false)}
            >
              <IconMinus size={14} />
            </Button>
          </>
        )}
      </div>
      {status && (
        <p role="status" className="sr-only">
          {status}
        </p>
      )}
      <div
        hidden={!open}
        className="flex min-h-0 flex-1 flex-col border-t border-border [&[hidden]]:hidden"
      >
        {children}
      </div>
    </section>
  )
}
