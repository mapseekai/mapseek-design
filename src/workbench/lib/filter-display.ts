import type { TFunction } from "i18next"

export const groupLabels = new Map([["all", "Match all"], ["any", "Match any"], ["none", "Match none"]])
export const operators = new Map([
  ["==", "="], ["!=", "≠"], [">=", "≥"], ["<=", "≤"], ["<", "<"], [">", ">"],
])

export function filterGroup(value: unknown): { mode: string; rules: unknown[] } | undefined {
  if (!Array.isArray(value)) return
  if (value[0] === "!" && value.length === 2 && Array.isArray(value[1]) && value[1][0] === "any")
    return { mode: "none", rules: value[1].slice(1) }
  if (groupLabels.has(value[0])) return { mode: value[0], rules: value.slice(1) }
}

export function isZoomStep(value: unknown): boolean {
  return Array.isArray(value) && value[0] === "step" && value.length >= 5 && value.length % 2 === 1 &&
    Array.isArray(value[1]) && value[1][0] === "zoom" && value[1].length === 1 &&
    value.every((item, i) => i < 3 || i % 2 === 0 || typeof item === "number")
}

export function zoomRange(value: unknown[], i: number) {
  if (i === 2) return `z < ${value[3]}`
  if (i === value.length - 1) return `z ≥ ${value[i - 1]}`
  return `${value[i - 1]} ≤ z < ${value[i + 1]}`
}

function literal(value: unknown): string {
  if (Array.isArray(value)) return value.map(literal).join(", ")
  if (typeof value === "string") return value === "" || /[,\s]|^(true|false|null|[+-]?[\d.]+)$/.test(value) ? JSON.stringify(value) : value
  return typeof value === "object" && value !== null ? "GeoJSON" : String(value)
}

export function describeFilter(value: unknown, t: TFunction): string {
  if (value === undefined || value === true) return t("All features")
  if (value === false) return t("No features")
  if (!Array.isArray(value)) return literal(value)
  const [op, left, right] = value
  const describe = (item: unknown): string => Array.isArray(item) ? describeFilter(item, t) : literal(item)
  const group = filterGroup(value)
  if (group) {
    if (!group.rules.length) return t(group.mode === "any" ? "No features" : "All features")
    return t(groupLabels.get(group.mode) ?? group.mode) + " (" + group.rules.map(child => describeFilter(child, t)).join(" · ") + ")"
  }
  if (op === "zoom") return "z"
  if (op === "get" && value.length === 2) return String(left)
  if (op === "geometry-type") return t("Geometry type")
  if (op === "literal") return literal(left)
  if (operators.has(op) && value.length === 3) {
    const geometry = left === "$type" || (Array.isArray(left) && left[0] === "geometry-type")
    const type = right === "LineString" ? "Line" : right
    return [geometry ? t("Geometry type") : describe(left), operators.get(op),
      geometry && typeof type === "string" ? t(type) : describe(right)].join(" ")
  }
  if (op === "!" && value.length === 2) {
    if (Array.isArray(left) && ["in", "has"].includes(left[0]))
      return describeFilter(["!" + left[0], ...left.slice(1)], t)
    return t("Not") + " (" + describeFilter(left, t) + ")"
  }
  if ((op === "has" || op === "!has") && value.length === 2)
    return describe(left) + " " + t(op === "has" ? "Field exists" : "Field missing")
  if ((op === "in" || op === "!in") && Array.isArray(left) && right?.[0] !== "literal")
    return describe(left) + (op === "in" ? " ∈ " : " ∉ ") + describe(right)
  if (op === "in" || op === "!in") {
    const items = Array.isArray(right) && right[0] === "literal" ? right[1] : value.slice(2)
    return describe(left) + (op === "in" ? " ∈ " : " ∉ ") + "[" + literal(items) + "]"
  }
  if (isZoomStep(value)) {
    const lines = []
    for (let i = 2; i < value.length; i += 2)
      lines.push(zoomRange(value, i) + " → " + describeFilter(value[i], t))
    return lines.join("\n")
  }
  if (op === "match" || op === "case") {
    const lines = []
    for (let i = op === "match" ? 2 : 1; i < value.length - 1; i += 2) {
      const when = op === "match" ? describe(left) + " ∈ [" + literal(value[i]) + "]" : describeFilter(value[i], t)
      lines.push(when + " → " + describeFilter(value[i + 1], t))
    }
    lines.push(t("Otherwise") + " → " + describeFilter(value.at(-1), t))
    return lines.join("\n")
  }
  return String(op) + "(" + value.slice(1).map(describe).join(", ") + ")"
}
