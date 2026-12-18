import { useLayoutEffect, useRef, type ReactNode } from "react"
import { createPortal } from "react-dom"
import type { Map as MapLibreMap } from "maplibre-gl"
import { IconMessage, IconX } from "@tabler/icons-react"
import { Button } from "../ui/components/button"

type Props = {
  map: MapLibreMap
  anchor: [number, number]
  editing: boolean
  saving: boolean
  onClose: () => void
  children: ReactNode
}

export function MapNotePopup({ map, anchor, editing, saving, onClose, children }: Props) {
  const popup = useRef<HTMLDivElement>(null)
  const container = map.getContainer()
  const [lng, lat] = anchor
  useLayoutEffect(() => {
    const node = popup.current
    if (!node) return
    // Keep the anchor visible beside the form, even when the sidebar is resized.
    const position = () => {
      const { x, y } = map.project([lng, lat])
      const w = node.offsetWidth,
        h = node.offsetHeight
      const width = container.clientWidth,
        height = container.clientHeight
      const clamp = (v: number, max: number) => Math.max(8, Math.min(v, max - 8))
      const right = x + 22 + w <= width - 8
      const side = right || x >= w + 30
      const left = side ? (right ? x + 22 : x - 22 - w) : x - w / 2
      const top = side ? y - h / 2 : y < height / 2 ? y + 22 : y - 22 - h
      node.style.transform = `translate(${Math.round(clamp(left, width - w))}px,${Math.round(clamp(top, height - h))}px)`
    }
    position()
    map.on("move", position)
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(position)
    observer?.observe(container)
    observer?.observe(node)
    const focus = node.querySelector<HTMLElement>('textarea, [role="combobox"]')
    focus?.focus({ preventScroll: true })
    return () => {
      map.off("move", position)
      observer?.disconnect()
    }
  }, [map, container, lng, lat, editing])
  const close = () => {
    if (saving) return
    onClose()
    map.getCanvas().focus({ preventScroll: true })
  }
  const title = editing ? "编辑批注" : "添加批注"
  return createPortal(
    <div
      ref={popup}
      role="dialog"
      aria-label={title}
      data-wd-key="map-note-popup"
      className="absolute top-0 left-0 z-20 flex flex-col overflow-hidden rounded-md border border-border bg-popover font-sans text-body-sm text-popover-foreground"
      onKeyDown={(e) => {
        if (
          e.key !== "Escape" ||
          e.defaultPrevented ||
          e.nativeEvent.isComposing ||
          !e.currentTarget.contains(e.target as Node) ||
          e.currentTarget.querySelector('[aria-haspopup][aria-expanded="true"]')
        )
          return
        e.stopPropagation()
        e.preventDefault()
        close()
      }}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
        <IconMessage className="size-4 text-primary" />
        <span className="text-body-md-strong">{title}</span>
        <Button
          className="ms-auto"
          size="icon-xs"
          variant="ghost"
          aria-label="关闭批注"
          disabled={saving}
          onClick={close}
        >
          <IconX />
        </Button>
      </div>
      <div className="flex min-h-0 flex-col gap-3 overflow-auto p-3 [&>*]:shrink-0">{children}</div>
    </div>,
    container,
  )
}
