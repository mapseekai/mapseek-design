import { useEffect, useRef } from "react"
import type { DragDropEventHandlers } from "@dnd-kit/react"

type Id = string | number
type Point = { x: number; y: number }
export type Drop = { source: Id; target: Id; above: boolean }
type Hit = Drop & { node: HTMLElement; edge: "above" | "below" | "inside" }

type Bounds = { first: HTMLElement; last: HTMLElement }

// Index folder boundaries once, without reading layout, so dragging over a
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
  let row = hit.closest<HTMLElement>("[data-layer-id],[data-group-name],[data-unfile]")
  // Resolve the list's one-pixel gap and the indentation beside grouped rows.
  if (!row && hit.tagName === "UL") {
    const rect = hit.getBoundingClientRect()
    const middle = rect.left + rect.width / 2
    row = doc.elementFromPoint(middle, y)?.closest<HTMLElement>("li") ??
      doc.elementFromPoint(middle, y - 1)?.closest<HTMLElement>("li") ?? null
  }
  if (!row || !panel.contains(row)) return
  if (row.hasAttribute("data-unfile")) {
    if (folder) return { node: row, edge: "inside", above: false, source, target: 0 }
    return
  }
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
      const groups = typeof source.id === "number" ? collectBounds(panel) : undefined
      const read = () => hitTest(panel, source.id, source.data.folder, point, groups)
      const paint = () => {
        frame = 0
        const hit = read()
        if (hit?.node === last?.node && hit?.edge === last?.edge) return
        if (last) delete last.node.dataset.drop
        if (hit) hit.node.dataset.drop = hit.edge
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
          panel.removeEventListener("scroll", schedule, true)
          cancelAnimationFrame(frame)
          if (last) delete last.node.dataset.drop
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
