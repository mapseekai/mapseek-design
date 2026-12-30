import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import i18n from "../i18n"
import { Task, TaskContent, TaskItem, TaskTrigger } from "../ui/ai-elements/task"
import type { AIMessage } from "../lib/ai-client"
import { toolLabels } from "../lib/ai-tool-labels"

type Step = NonNullable<AIMessage["step"]>

// Keep short summaries only. Tile data, images and model tool arguments stay out of the transcript.
export function describeStep(name: string, args: Record<string, unknown>, result: unknown): Step {
  const data = (result ?? {}) as Record<string, unknown>
  const failures = Array.isArray(data.errors) ? data.errors : []
  const reason = typeof data.error === "string" ? data.error.replace(/^AI_[A-Z_]+[：:]\s*/, "").slice(0, 480) : ""
  const error = reason || (data.valid === false || (name === "map_validate" && failures.length)
    ? i18n.t("Style validation failed")
    : name === "map_validate" && data.valid !== true ? i18n.t("No style validation result received") : undefined)
  const label = i18n.t(toolLabels[name] ?? "Map action")
  let title = label
  let detail = i18n.t("Completed")
  if (name === "map_search_layers") {
    const sep = i18n.t(", ")
    const ids = Array.isArray(args.layerIds) ? args.layerIds.filter((x) => typeof x === "string") : []
    const query = typeof args.query === "string" ? args.query : ""
    title = query || ids.join(sep) || i18n.t("All layers")
    const layers = Array.isArray(data.layers) ? data.layers.map((l) => l.id) : []
    const offset = Number(args.offset) || 0
    detail = [
      query && i18n.t("Keyword {{query}}", { query }),
      ids.length ? i18n.t("Specified layers {{ids}}", { ids: ids.join(sep) }) : "",
      i18n.t("Offset {{offset}} · Max {{limit}} per page", { offset, limit: args.limit ?? 20 }),
      !error && i18n.t("Matched {{total}}, returned {{count}}", { total: data.total ?? layers.length, count: layers.length }),
      ...layers,
    ]
      .filter(Boolean)
      .join("\n")
  } else if (name === "map_get_context")
    detail = i18n.t("{{name}} · {{count}} layers", {
      name: data.name || i18n.t("Current map"),
      count: data.layerCount ?? 0,
    })
  else if (name === "map_validate")
    detail = error ? failures.join("\n") : i18n.t("Style validation passed")
  else if (name.startsWith("map_apply_"))
    detail = [
      args.intentSummary,
      data.changed === false ? i18n.t("No style changes") : null,
      ...(Array.isArray(data.changedLayers) ? data.changedLayers : []),
    ]
      .filter(Boolean)
      .join("\n")
  else if (name === "map_set_view") detail = String(args.action ?? i18n.t("View updated"))
  else if (name === "map_render_preview") detail = i18n.t("Captured current map view")
  else if (name === "map_query_features" && Array.isArray(data.features))
    detail = i18n.t("Returned {{count}} features", { count: data.features.length })
  return {
    name,
    title: title.slice(0, 200),
    detail: error && name !== "map_search_layers" && name !== "map_validate" ? "" : detail.slice(0, 1200),
    error,
  }
}

function StepTask({ step, title }: { step: Step; title: string }) {
  const { t } = useTranslation()
  return (
    <Task defaultOpen={!!step.error}>
      <TaskTrigger
        title={title}
        status={step.error ? "failed" : "completed"}
        statusLabel={step.error ? t("Failed") : t("Completed")}
      />
      <TaskContent>
        {step.error && <TaskItem className="text-destructive">{step.error}</TaskItem>}
        {step.detail && <TaskItem className="max-h-40 overflow-auto whitespace-pre-wrap">{step.detail}</TaskItem>}
      </TaskContent>
    </Task>
  )
}

function TaskGroup({ title, steps, children }: { title: string; steps: Step[]; children: ReactNode }) {
  const { t } = useTranslation()
  const errors = steps.filter(step => step.error).length
  return (
    <Task defaultOpen={false}>
      <TaskTrigger
        title={title}
        status={errors ? "failed" : "completed"}
        statusLabel={errors
          ? t("{{count}} calls · {{errors}} failed", { count: steps.length, errors })
          : t("{{count}} calls", { count: steps.length })}
      />
      <TaskContent>{children}</TaskContent>
    </Task>
  )
}

export function CartographyTrace({ messages }: { messages: AIMessage[] }) {
  const { t } = useTranslation()
  const steps = messages.flatMap(m => m.step ? [m.step] : [])
  if (!steps.length) return null
  const groups: { name: string; steps: Step[]; intro?: string }[] = []
  for (const m of messages) {
    if (!m.step) {
      if (m.role === "assistant" && m !== messages.at(-1))
        groups.push({ name: "", steps: [], intro: m.content })
      continue
    }
    const step = m.step
    const last = groups.at(-1)
    if (last?.name === step.name) last.steps.push(step)
    else groups.push({ name: step.name, steps: [step] })
  }

  return (
    <TaskGroup title={t("Cartography actions")} steps={steps}>
      {groups.map(({ name, steps: items, intro }, i) => {
        if (intro !== undefined)
          return <TaskItem key={i} className="whitespace-pre-wrap">{intro}</TaskItem>
        const label = t(toolLabels[name] ?? "Map action")
        if (items.length === 1) {
          const title = name === "map_search_layers" ? label + " · " + items[0].title : label
          return <StepTask key={i} title={title} step={items[0]} />
        }
        return (
          <TaskGroup key={i} title={label} steps={items}>
            {items.map((step, j) => (
              <StepTask key={j} title={String(j + 1) + ". " + step.title} step={step} />
            ))}
          </TaskGroup>
        )
      })}
    </TaskGroup>
  )
}
