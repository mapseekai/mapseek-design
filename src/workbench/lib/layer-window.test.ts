import { expect, it } from "vitest"
import { indexLayerRows } from "./layer-window"

it("keeps scroll work independent of the total row count after indexing", () => {
  let reads = 0
  const rows = Array.from({ length: 10_000 }, (_, i) => ({
    get id() { reads++; return String(i) },
    pinned: i === 8100,
    folder: i === 100 ? { last: 8000, empty: false } : undefined,
  }))
  const { offsets, visibleRows } = indexLayerRows(rows, 16)
  reads = 0
  for (const i of [200, 3000, 7980, 1234]) {
    expect(visibleRows(offsets[i] + 1, offsets[i + 2] - 1, "8500", "9900")).toEqual([
      0, 100, i, i + 1, 8000, 8100, 8499, 8500, 8501, 9900, 9999,
    ])
  }
  expect(reads).toBe(0)
})

it("handles exact viewport boundaries, empty groups and focus on either edge", () => {
  const rows = [{ id: -1, folder: { last: 0, empty: true } }, { id: "one" }, { id: "two" }, { id: 0 }]
  const { offsets, visibleRows } = indexLayerRows(rows, 14)
  expect(offsets).toEqual([7, 63, 92, 121, 150])
  expect(visibleRows(92, 92)).toEqual([0, 1, 2, 3])
  expect(visibleRows(200, 240, -1)).toEqual([0, 1, 3])
  expect(visibleRows(-200, -40, 0)).toEqual([0, 2, 3])
  expect(visibleRows(200, 240, "removed", "missing")).toEqual([0, 3])
})
