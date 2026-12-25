import { createExpression } from "@maplibre/maplibre-gl-style-spec"

export function validateFilterExpression(next: unknown) {
  const result = createExpression(next, "filter", {
    type: "boolean", "property-type": "data-driven", transition: false,
  })
  return result.result === "error" ? result.value.map(error => error.message) : []
}

// Only flatten comparisons that the three inputs can represent losslessly.
export function comparisonRows(filter: unknown[], source = false) {
  const excluded = filter.length === 2 && filter[0] === "!" && Array.isArray(filter[1]) && filter[1][0] === "any"
  const root = excluded ? filter[1] as unknown[] : filter
  const grouped = root[0] === "all" || root[0] === "any"
  const conditions = grouped ? root.slice(1) : [root]
  if (!source && !conditions.length) return
  const rows: unknown[] = [excluded ? "none" : grouped ? root[0] : "all"]
  for (const condition of conditions) {
    if (!Array.isArray(condition)) return
    const negate = condition.length === 2 && condition[0] === "!" && Array.isArray(condition[1])
    const item = negate ? condition[1] : condition
    if (source && item[0] === "has" && item.length === 2 && typeof item[1] === "string") {
      rows.push([negate ? "!has" : "has", item[1]])
      continue
    }
    if (source && item[0] === "in" && item.length === 3 && Array.isArray(item[1]) &&
        item[1].length === 2 && item[1][0] === "get" && typeof item[1][1] === "string" &&
        Array.isArray(item[2]) && item[2].length === 2 && item[2][0] === "literal" &&
        Array.isArray(item[2][1]) && item[2][1].every((v: unknown) => ["string", "number", "boolean"].includes(typeof v))) {
      rows.push([negate ? "!in" : "in", item[1][1], ...item[2][1]])
      continue
    }
    if (condition.length !== 3) return
    const [op, get, value] = condition
    if (!["==", "!=", ">", ">=", "<", "<="].includes(op) ||
        !Array.isArray(get) || get.length !== 2 || get[0] !== "get" ||
        typeof get[1] !== "string" ||
        !["string", "number", "boolean"].includes(typeof value)) return
    rows.push([op, get[1], value])
  }
  return rows
}

export function restoreComparisons(rows: unknown[]) {
  const [op, ...conditions] = rows
  if (!["all", "any", "none"].includes(String(op))) return rows
  const expressions = conditions.map((row) => {
    if (!Array.isArray(row) || typeof row[1] !== "string") return row
    // GeoJSON source expressions treat $type and $id as ordinary property names.
    if (row[0] === "has" || row[0] === "!has") {
      const expression = ["has", row[1]]
      return row[0] === "has" ? expression : ["!", expression]
    }
    if (row[0] === "in" || row[0] === "!in") {
      const expression = ["in", ["get", row[1]], ["literal", row.slice(2)]]
      return row[0] === "in" ? expression : ["!", expression]
    }
    return [row[0], ["get", row[1]], row[2]]
  })
  return op === "none" ? ["!", ["any", ...expressions]] : [op, ...expressions]
}
