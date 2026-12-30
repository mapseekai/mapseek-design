import { z } from "zod"
import type { LanguageModelUsage } from "ai"
import i18n from "../i18n"
import type { AgentOptions } from "./ai-client"
import { isImagePart } from "./ai-images"

export const specialties = { color: "Color palette", labels: "Labeling", check: "Map check" } as const
export type Specialty = keyof typeof specialties
export const planSchema = z.object({
  title: z.string().min(1).max(100),
  summary: z.string().max(600),
  steps: z.array(z.object({
    title: z.string().min(1).max(100),
    layerIds: z.array(z.string().max(256)).max(50),
    change: z.string().min(1).max(800),
  })).min(1).max(12),
})
export type MapPlan = z.infer<typeof planSchema>

const count = z.number().int().nonnegative()
const tokens = z.object({
  inputTokens: count, outputTokens: count, reasoningTokens: count.optional(), cachedInputTokens: count.optional(),
  totalTokens: count, estimated: z.boolean(),
})
const step = tokens.extend({
  main: z.boolean().optional(), label: z.string(), ms: count, failed: z.boolean(),
  tools: z.array(z.object({ name: z.string(), ms: count, status: z.enum(["ok", "error", "pending"]) })),
})
export const reportSchema = z.object({
  status: z.enum(["running", "waiting", "planned", "done", "stopped", "failed"]),
  reason: z.string().optional(),
  plan: planSchema.optional(),
  reviews: z.array(z.object({ role: z.enum(["color", "labels", "check"]), text: z.string() })),
  steps: z.array(step),
  ms: count,
})
export type Report = z.infer<typeof reportSchema>
type Step = z.infer<typeof step>
const maxRunTokens = 262144
const tokenLimitMessage = () => i18n.t("Reached the token limit for a single task. Split the task and continue.")

export function tokenUsage(usage: Partial<LanguageModelUsage>, input: number, output: number) {
  const estimated = usage.inputTokens === undefined || usage.outputTokens === undefined
  const inputTokens = usage.inputTokens ?? input
  const outputTokens = usage.outputTokens ?? output
  return {
    inputTokens, outputTokens,
    reasoningTokens: usage.outputTokenDetails?.reasoningTokens,
    cachedInputTokens: usage.inputTokenDetails?.cacheReadTokens,
    totalTokens: estimated ? inputTokens + outputTokens : usage.totalTokens ?? inputTokens + outputTokens,
    estimated,
  }
}
export function estimateTokens(value: unknown) {
  let images = 0
  const data = JSON.stringify(value, (_, item) => {
    if (isImagePart(item)) {
      images++
      return ""
    }
    return item
  })
  return Math.ceil(new TextEncoder().encode(data).length / 3) + images * 1500
}

export function trackRun(options: Pick<AgentOptions, "signal" | "assertCurrent" | "onReport">) {
  const start = performance.now()
  const report: Report = { status: "running", steps: [], reviews: [], ms: 0 }
  let spent = 0
  let reason = ""
  let failedEdits = 0
  let failedTools = 0
  let last = ""
  let repeats = 0
  const tools = new Map<string, Step["tools"][number]>()
  function publish(status = report.status, detail?: string) {
    report.status = status
    report.ms = Math.round(performance.now() - start)
    report.reason = detail ?? (reason || undefined)
    options.onReport?.(structuredClone(report))
  }
  function add(s: Step) {
    report.steps.push(s)
    spent += s.totalTokens
    if (spent >= maxRunTokens) reason ||= tokenLimitMessage()
    publish()
  }
  function check(input = 0) {
    options.signal.throwIfAborted()
    options.assertCurrent()
    if (spent + input >= maxRunTokens) reason ||= tokenLimitMessage()
    if (reason) throw Error(reason)
    return maxRunTokens - spent - input
  }
  function allow(name: string, input: Record<string, unknown>) {
    const signature = name + JSON.stringify(input, (_, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v)
    repeats = signature === last ? repeats + 1 : 1
    last = signature
    if (repeats >= 3) reason ||= i18n.t("Repeated identical tool call parameters. Execution stopped.")
    return !reason
  }
  function record(id: string, name: string, result: unknown, started: number) {
    const failed = !!result && typeof result === "object" && ("error" in result || ("valid" in result && !result.valid))
    if (name.startsWith("map_apply_")) failedEdits = failed ? failedEdits + 1 : 0
    failedTools = failed ? failedTools + 1 : 0
    if (failedEdits >= 2) reason ||= i18n.t("Two consecutive style edits failed. Execution stopped.")
    if (failedTools >= 3) reason ||= i18n.t("Three consecutive tool calls failed. Execution stopped.")
    const item = toolInfo(id, name)
    item.ms = Math.round(performance.now() - started)
    item.status = failed ? "error" : "ok"
  }
  function toolInfo(id: string, name: string) {
    const item = tools.get(id) ?? { name, ms: 0, status: "pending" as const }
    tools.set(id, item)
    return item
  }
  return { add, check, allow, record, toolInfo, report, publish, stopped: () => !!reason }
}
export type Run = ReturnType<typeof trackRun>
