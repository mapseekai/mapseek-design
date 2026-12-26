import type { ReactNode } from "react"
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
    ? "样式校验未通过"
    : name === "map_validate" && data.valid !== true ? "未收到样式校验结果" : undefined)
  const label = toolLabels[name] ?? "地图操作"
  let title = label
  let detail = "已完成"
  if (name === "map_search_layers") {
    const ids = Array.isArray(args.layerIds) ? args.layerIds.filter((x) => typeof x === "string") : []
    const query = typeof args.query === "string" ? args.query : ""
    title = query || ids.join("、") || "全部图层"
    const layers = Array.isArray(data.layers) ? data.layers.map((l) => l.id) : []
    const offset = Number(args.offset) || 0
    detail = [
      query && "关键词 " + query,
      ids.length ? "指定图层 " + ids.join("、") : "",
      `起始位置 ${offset} · 每次最多 ${args.limit ?? 20} 个`,
      !error && `共匹配 ${data.total ?? layers.length} 个，返回 ${layers.length} 个`,
      ...layers,
    ]
      .filter(Boolean)
      .join("\n")
  } else if (name === "map_get_context")
    detail = `${data.name || "当前地图"} · ${data.layerCount ?? 0} 个图层`
  else if (name === "map_validate")
    detail = error ? failures.join("\n") : "样式校验通过"
  else if (name.startsWith("map_apply_"))
    detail = [
      args.intentSummary,
      data.changed === false ? "样式无变化" : null,
      ...(Array.isArray(data.changedLayers) ? data.changedLayers : []),
    ]
      .filter(Boolean)
      .join("\n")
  else if (name === "map_set_view") detail = String(args.action ?? "视图已更新")
  else if (name === "map_render_preview") detail = "已截取当前地图视图"
  else if (name === "map_query_features" && Array.isArray(data.features))
    detail = `返回 ${data.features.length} 个要素`
  return {
    name,
    title: title.slice(0, 200),
    detail: error && name !== "map_search_layers" && name !== "map_validate" ? "" : detail.slice(0, 1200),
    error,
  }
}

function StepTask({ step, title }: { step: Step; title: string }) {
  return (
    <Task defaultOpen={!!step.error}>
      <TaskTrigger
        title={title}
        status={step.error ? "failed" : "completed"}
        statusLabel={step.error ? "失败" : "已完成"}
      />
      <TaskContent>
        {step.error && <TaskItem className="text-destructive">{step.error}</TaskItem>}
        {step.detail && <TaskItem className="max-h-40 overflow-auto whitespace-pre-wrap">{step.detail}</TaskItem>}
      </TaskContent>
    </Task>
  )
}

function TaskGroup({ title, steps, children }: { title: string; steps: Step[]; children: ReactNode }) {
  const errors = steps.filter(step => step.error).length
  return (
    <Task defaultOpen={false}>
      <TaskTrigger
        title={title}
        status={errors ? "failed" : "completed"}
        statusLabel={steps.length + " 次" + (errors ? " · " + errors + " 次失败" : "")}
      />
      <TaskContent>{children}</TaskContent>
    </Task>
  )
}

export function CartographyTrace({ messages }: { messages: AIMessage[] }) {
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
    <TaskGroup title="配图操作" steps={steps}>
      {groups.map(({ name, steps: items, intro }, i) => {
        if (intro !== undefined)
          return <TaskItem key={i} className="whitespace-pre-wrap">{intro}</TaskItem>
        const label = toolLabels[name] ?? "地图操作"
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
