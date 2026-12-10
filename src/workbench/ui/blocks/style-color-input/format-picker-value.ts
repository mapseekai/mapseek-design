export function formatPickerValue(value: unknown, formatted?: string): string {
  if (formatted) return formatted
  if (!Array.isArray(value)) return ""

  const [r, g, b, rawA] = value
  const safeR = Math.round(Number(r) || 0)
  const safeG = Math.round(Number(g) || 0)
  const safeB = Math.round(Number(b) || 0)
  const alpha = Number(rawA)
  const safeA = Number.isFinite(alpha) ? alpha : 1

  return `rgba(${safeR}, ${safeG}, ${safeB}, ${safeA})`
}
