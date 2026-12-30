type RowId = string | number
type Row = { id: RowId; pinned?: boolean; folder?: { last: number; empty: boolean } }

// Index only when the row model or font size changes, never on a scroll event.
export function indexLayerRows(rows: Row[], rem: number) {
  const offsets = [rem / 2] // pt-2
  const byId = new Map<RowId, number>()
  const pinned = [0, rows.length - 1]
  const groups: { first: number; last: number }[] = []
  let group: { first: number; last: number } | undefined
  for (const [i, row] of rows.entries()) {
    byId.set(row.id, i)
    if (row.pinned) pinned.push(i)
    // h-8, gap-px, folder borders, and the empty-folder hint (18px line + pb-2).
    const extra = row.folder ? 2 + (row.folder.empty ? 18 + rem / 2 : 0) : 0
    offsets.push(offsets[i] + 2 * rem + extra + 1)
    if (row.folder) group = { first: i, last: row.folder.last }
    if (group && i <= group.last) groups[i] = group
  }

  function visibleRows(top: number, bottom: number, focused?: RowId, dragging?: RowId) {
    // Locate the first row whose bottom reaches the overscan range.
    let low = 0
    let high = rows.length
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      if (offsets[mid + 1] < top) low = mid + 1
      else high = mid
    }

    const mounted = new Set<number>()
    function include(i: number) {
      if (i < 0 || i >= rows.length) return
      mounted.add(i)
      // Drag hit testing needs both edges of each partially mounted group.
      const folder = groups[i]
      if (folder) mounted.add(folder.first).add(folder.last)
    }
    for (const i of pinned) include(i)
    for (let i = low; i < rows.length && offsets[i] <= bottom; i++) include(i)
    const drag = dragging === undefined ? undefined : byId.get(dragging)
    if (drag !== undefined) include(drag)
    const focus = focused === undefined ? undefined : byId.get(focused)
    if (focus !== undefined) {
      // Retain neighboring Tab stops even after the focused row scrolls away.
      include(focus - 1)
      include(focus)
      include(focus + 1)
    }
    return [...mounted].sort((a, b) => a - b)
  }
  return { offsets, visibleRows }
}
