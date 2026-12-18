import { useLayoutEffect, useRef, useState, type ReactElement, type CSSProperties } from "react"
import { flushSync } from "react-dom"
import { useDragDropMonitor } from "@dnd-kit/react"

export type ListPosition = Pick<React.AriaAttributes, "aria-posinset" | "aria-setsize">

export type LayerRow = {
  id: string | number
  pinned?: boolean
  folder?: { last: number; empty: boolean }
  render(position: ListPosition): ReactElement
}

// Quantize scroll updates so small wheel movements don't rerender the list.
const block = 128

export function LayerWindow({ rows }: { rows: LayerRow[] }) {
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

  const items: ReactElement[] = []
  if (!windowed) {
    for (const row of rows) items.push(row.render({}))
  } else {
    // Keep true list edges for hit testing in the padding and Tab entry from either side.
    const mounted = new Set([0, rows.length - 1])
    const { top, height, rem } = viewport
    const offsets = [rem / 2] // pt-2
    for (const [i, row] of rows.entries()) {
      // h-8, gap-px, folder borders, and the empty-folder hint (18px line + pb-2).
      const extra = row.folder ? 2 + (row.folder.empty ? 18 + rem / 2 : 0) : 0
      offsets.push(offsets[i] + 2 * rem + extra + 1)
      const visible = offsets[i + 1] >= top - block && offsets[i] <= top + height + 2 * block
      if (visible || row.pinned || row.id === dragging) mounted.add(i)
      if (row.id === focused) {
        // Keep the adjacent Tab stops even when scrolling away from focus.
        mounted.add(i - 1).add(i).add(i + 1)
      }
    }

    // Drag hit testing needs both outer edges of each partially mounted group.
    // Walk backward so a mounted child can retain its header and final sibling.
    let next = rows.length
    for (let i = rows.length - 1; i >= 0; i--) {
      if (mounted.has(i)) next = i
      const folder = rows[i].folder
      if (folder && next <= folder.last) mounted.add(i).add(folder.last)
    }

    let start = 0
    for (const [i, row] of rows.entries()) {
      if (!mounted.has(i)) continue
      if (i > start) {
        items.push(<li key={`space-${start}`} aria-hidden="true" role="presentation"
          className="pointer-events-none h-(--spacer-height) shrink-0"
          style={{ "--spacer-height": `${offsets[i] - offsets[start] - 1}px` } as CSSProperties} />)
      }
      items.push(row.render({ "aria-posinset": i + 1, "aria-setsize": rows.length }))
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
