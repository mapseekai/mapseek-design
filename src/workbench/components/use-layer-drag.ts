import { useEffect, useRef } from "react"
import type { DragDropEventHandlers } from "@dnd-kit/react"

type Id = string | number
type Point = { x: number; y: number }
export type Drop = { source: Id; target: Id; above: boolean; edge: "above" | "below" | "inside" }
type Hit = Drop & { node: HTMLElement }

type Bounds = { first: HTMLElement; last: HTMLElement }

// Index mounted folder boundaries, without reading layout, so dragging over a
// large expanded folder doesn't walk all of its children on every frame.
function collectBounds(panel: Element) {
  const groups = new Map<string, Bounds>()
  for (const row of panel.querySelectorAll<HTMLElement>("li[data-group-name],li[data-folder]")) {
    const { groupName, folder } = row.dataset
    if (groupName) groups.set(groupName, { first: row, last: row })
    const group = folder && groups.get(folder)
    if (group) group.last = row
  }
  return groups
}

// The browser already knows which visible row is under the pointer. Avoid
// observing, measuring and sorting hundreds of off-screen drop targets.
function hitTest(panel: Element, source: Id, folder: unknown, { x, y }: Point, groups?: Map<string, Bounds>): Hit | undefined {
  const doc = panel.ownerDocument
  const hit = doc.elementFromPoint(x, y)
  if (!hit || !panel.contains(hit)) return
  let row = hit.closest<HTMLElement>("[data-layer-id],[data-group-name]")
  // Resolve the list's one-pixel gap and the indentation beside grouped rows.
  if (!row && hit.tagName === "UL") {
    const rect = hit.getBoundingClientRect()
    const middle = rect.left + rect.width / 2
    row = doc.elementFromPoint(middle, y)?.closest<HTMLElement>("li") ??
      doc.elementFromPoint(middle, y - 1)?.closest<HTMLElement>("li") ?? null
  }
  if (!row && typeof source === "string" && (hit.tagName === "UL" || hit.tagName === "NAV")) {
    const list = hit.tagName === "UL" ? hit : hit.querySelector("ul")
    const first = list?.firstElementChild
    const last = list?.lastElementChild
    if (first instanceof HTMLElement && y < first.getBoundingClientRect().top) row = first
    else if (last instanceof HTMLElement && y >= last.getBoundingClientRect().bottom) row = last
  }
  if (!row || !panel.contains(row)) return
  const { layerId, groupName, position } = row.dataset
  if (typeof source === "number") {
    // A folder moves as a block. Pointing at any of its children targets
    // the outer edge of the whole destination group.
    const name = groupName ?? row.dataset.folder
    const group = name ? groups?.get(name) : undefined
    const target = group ? -Number(group.first.dataset.position) - 1 : layerId
    if (target === undefined || target === source) return
    const above = Number(group?.first.dataset.position ?? position) > -source - 1
    const node = group ? (above ? group.first : group.last) : row
    return { node, edge: above ? "above" : "below", source, target, above }
  }
  // The outer edges and indentation belong to the root list. The middle
  // of another folder's header still accepts the layer into that folder.
  const name = groupName ?? row.dataset.folder
  const group = name && groups?.get(name)
  if (group) {
    const rect = row.getBoundingClientRect()
    const gutter = x < rect.left
    const above = row === group.first && (y < rect.top + 8 || name === folder)
    const below = row === group.last && y >= rect.bottom - 8
    if (above || below || gutter) {
      const before = above && !below
      return {
        node: before ? group.first : group.last,
        edge: before ? "above" : "below",
        source, target: -Number(group.first.dataset.position) - 1, above: before,
      }
    }
  }
  if (groupName !== undefined) {
    if (groupName === folder) return
    return { node: row, edge: "inside", source, target: -Number(position) - 1, above: false }
  }
  if (layerId === undefined || source === layerId) return
  const rect = row.getBoundingClientRect()
  const above = y < rect.top + rect.height / 2
  return { node: row, edge: above ? "above" : "below", source, target: layerId, above }
}

export function useLayerDrag(commit: (drop: Drop) => void): Partial<DragDropEventHandlers> {
  const session = useRef<{
    move(point: Point): void
    finish(point?: Point): Hit | undefined
  } | null>(null)

  useEffect(() => () => { session.current?.finish() }, [])
  return {
    onDragStart({ operation }) {
      const source = operation.source
      const panel = source?.element?.closest('[data-wd-key="layer-list"]')
      if (!source || !panel) return
      let point = operation.position.current
      let frame = 0
      let last: Hit | undefined
      let groups = collectBounds(panel)
      // Scrolling the virtual list replaces rows under a stationary pointer.
      const list = panel.querySelector("ul")
      const observer = new MutationObserver(() => {
        groups = collectBounds(panel)
        schedule()
      })
      if (list) observer.observe(list, { childList: true })
      const read = () => hitTest(panel, source.id, source.data.folder, point, groups)
      const clearMarker = () => {
        if (last) {
          delete last.node.dataset.drop
          delete last.node.dataset.rootDrop
        }
      }
      const paint = () => {
        frame = 0
        const hit = read()
        if (hit?.node === last?.node && hit?.edge === last?.edge && hit?.target === last?.target) return
        clearMarker()
        if (hit) hit.node.dataset.drop = hit.edge
        if (hit && typeof hit.target === "number") hit.node.dataset.rootDrop = ""
        last = hit
      }
      const schedule = () => {
        if (!frame) frame = requestAnimationFrame(paint)
      }
      panel.addEventListener("scroll", schedule, true)
      session.current = {
        move(next) {
          point = next
          schedule()
        },
        finish(next) {
          observer.disconnect()
          panel.removeEventListener("scroll", schedule, true)
          cancelAnimationFrame(frame)
          clearMarker()
          if (!next) return
          // Use the painted edge when the pointer hasn't moved since the
          // last frame. Otherwise resolve the final position synchronously.
          if (!frame && point.x === next.x && point.y === next.y) return last
          point = next
          return read()
        },
      }
      schedule()
    },
    onDragMove({ to }) {
      if (to) session.current?.move(to)
    },
    onDragEnd({ operation, canceled, nativeEvent }) {
      const point = nativeEvent instanceof PointerEvent
        ? { x: nativeEvent.clientX, y: nativeEvent.clientY } : operation.position.current
      const drop = session.current?.finish(canceled ? undefined : point)
      session.current = null
      if (drop) commit(drop)
    },
  }
}
