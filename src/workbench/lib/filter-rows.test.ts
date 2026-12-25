import { expect, it } from "vitest"
import { comparisonRows, restoreComparisons } from "./filter-rows"

it.each(["$type", "$id"])("preserves source has predicates on %s when a sibling changes", key => {
  for (const predicate of [["has", key], ["!", ["has", key]]]) {
    const rows = comparisonRows(["all", predicate, ["==", ["get", "class"], "road"]], true)
    if (!rows) throw new Error("Expected editable source conditions")
    rows[2] = ["==", "class", "rail"]
    expect(restoreComparisons(rows)).toEqual(["all", predicate, ["==", ["get", "class"], "rail"]])
  }
})

it.each(["$type", "$id"])("keeps explicit get expressions when editing %s", key => {
  const filter = ["all", ["==", ["get", key], "road"]]
  const rows = comparisonRows(filter, true)
  if (!rows) throw new Error("Expected editable expression")
  expect(restoreComparisons(rows)).toEqual(filter)
})
