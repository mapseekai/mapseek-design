import { useLayoutEffect, useMemo, useRef, useState, type ReactElement, type CSSProperties } from "react"
import { flushSync } from "react-dom"
import { useDragDropMonitor } from "@dnd-kit/react"
import { indexLayerRows } from "../lib/layer-window"

export type ListPosition = Pick<React.AriaAttributes, "aria-posinset" | "aria-setsize">

export type LayerRow = {
  id: string | number
  pinned?: boolean
  folder?: { last: number; empty: boolean }
  position: number
  layerIndex?: number
}

// Quantize scroll updates so small wheel movements don't rerender the list.
const block = 128

export function LayerWindow({ rows, renderRow }: {
  rows: LayerRow[]
  renderRow(row: LayerRow, aria: ListPosition): ReactElement
}) {
  const list = useRef<HTMLUListElement>(null)
  const [viewport, setViewport] = useState({ top: 0, height: 600, rem: 16 })
  const [focused, setFocused] = useState<LayerRow["id"]>()
  const [dragging, setDragging] = useState<LayerRow["id"]>()
  useDragDropMonitor({
    onDragStart: ({ operation }) => setDragging(operation.source?.id),
    onDragEnd: () => setDragging(undefined),
  })

  const windowed = rows.length > 60
  useLayoutEffect(() => {
    const nav = list.current?.parentElement
    if (!nav || !windowed) return
    let lastTop = Math.floor(nav.scrollTop / block) * block
    const updateTop = (top: number) =>
      setViewport(prev => prev.top === top ? prev : { ...prev, top })
    const scroll = () => {
      const top = Math.floor(nav.scrollTop / block) * block
      if (top === lastTop) return
      // Scrollbar jumps can skip the entire overscan. Fill the new viewport
      // before paint, while keeping ordinary wheel events batched.
      const jump = Math.abs(top - lastTop) > block
      lastTop = top
      if (jump) flushSync(() => updateTop(top))
      else updateTop(top)
    }
    const resize = () => {
      const height = nav.clientHeight
      const rem = parseFloat(getComputedStyle(nav.ownerDocument.documentElement).fontSize) || 16
      setViewport(prev => prev.height === height && prev.rem === rem ? prev : { ...prev, height, rem })
    }
    updateTop(lastTop)
    resize()
    nav.addEventListener("scroll", scroll)
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : undefined
    observer?.observe(nav)
    return () => {
      observer?.disconnect()
      nav.removeEventListener("scroll", scroll)
    }
  }, [windowed])

  const index = useMemo(() => windowed ? indexLayerRows(rows, viewport.rem) : null, [rows, viewport.rem, windowed])
  const items: ReactElement[] = []
  if (!index) {
    for (const row of rows) items.push(renderRow(row, {}))
  } else {
    const { top, height } = viewport
    const { offsets, visibleRows } = index
    let start = 0
    for (const i of visibleRows(top - block, top + height + 2 * block, focused, dragging)) {
      const row = rows[i]
      if (i > start) {
        items.push(<li key={`space-${start}`} aria-hidden="true" role="presentation"
          className="pointer-events-none h-(--spacer-height) shrink-0"
          style={{ "--spacer-height": `${offsets[i] - offsets[start] - 1}px` } as CSSProperties} />)
      }
      items.push(renderRow(row, { "aria-posinset": i + 1, "aria-setsize": rows.length }))
      start = i + 1
    }
  }

  return (
    <ul ref={list} className="m-0 flex flex-col gap-px p-0 pt-2 pb-6"
      onFocusCapture={event => {
        const row = event.target.closest("li")
        if (row?.parentElement !== event.currentTarget) return
        const position = row.getAttribute("aria-posinset")
        if (position) setFocused(rows[Number(position) - 1]?.id)
      }}>
      {items}
    </ul>
  )
}
