import { IconAlertCircle, IconCheck, IconListDetails, IconSearch, IconStack2 } from "@tabler/icons-react"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceLine,
  TraceTitle,
  TraceIcon,
  TraceDescription,
} from "../ui/components/trace"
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

function StepLine({ step, index }: { step: Step; index?: number }) {
  return (
    <TraceCollapsible defaultOpen={!!step.error}>
      <TraceCollapsibleTrigger>
        <TraceLine status={step.error ? "error" : undefined}>
          <TraceIcon>{step.error ? <IconAlertCircle /> : <IconCheck className="text-primary" />}</TraceIcon>
          <TraceTitle title={step.title}>
            {index !== undefined ? `${index + 1}. ` : ""}
            {step.title}
          </TraceTitle>
          {step.error && <span className="shrink-0">失败</span>}
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        {step.error && <p className="mb-1 wrap-anywhere text-destructive">{step.error}</p>}
        <div className="max-h-40 overflow-auto whitespace-pre-wrap wrap-anywhere">{step.detail}</div>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}

export function CartographyTrace({ messages }: { messages: AIMessage[] }) {
  const steps = messages.flatMap((m) => (m.step ? [m.step] : []))
  const errors = steps.filter((s) => s.error).length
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
  if (!steps.length) return null
  return (
    <div className="min-w-0 rounded-lg border border-border bg-muted/30 p-2.5 text-body-sm">
      <Trace>
        <TraceCollapsible>
          <TraceCollapsibleTrigger>
            <TraceLine>
              <TraceIcon>
                <IconListDetails />
              </TraceIcon>
              <TraceTitle>配图操作</TraceTitle>
              <TraceDescription>{steps.length} 次</TraceDescription>
              {errors > 0 ? (
                <span className="shrink-0 text-destructive">{errors} 次失败</span>
              ) : (
                <IconCheck className="size-4 text-primary" />
              )}
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent>
            <Trace>
              {groups.map(({ name, steps: items, intro }, i) => {
                if (intro !== undefined)
                  return (
                    <p key={i} className="whitespace-pre-wrap wrap-anywhere">
                      {intro}
                    </p>
                  )
                const count = items.filter((s) => s.error).length
                const label = toolLabels[name] ?? "地图操作"
                if (items.length === 1)
                  return (
                    <StepLine
                      key={i}
                      step={{
                        ...items[0],
                        title: name === "map_search_layers" ? label + " · " + items[0].title : label,
                      }}
                    />
                  )
                return (
                  <TraceCollapsible key={i}>
                    <TraceCollapsibleTrigger>
                      <TraceLine>
                        <TraceIcon>
                          {name === "map_search_layers" ? <IconSearch /> : <IconStack2 />}
                        </TraceIcon>
                        <TraceTitle>{label}</TraceTitle>
                        <TraceDescription>{items.length} 次</TraceDescription>
                        {count > 0 && <span className="shrink-0 text-destructive">{count} 次失败</span>}
                      </TraceLine>
                    </TraceCollapsibleTrigger>
                    <TraceCollapsibleContent>
                      <Trace>
                        {items.map((step, j) => (
                          <StepLine key={j} index={j} step={step} />
                        ))}
                      </Trace>
                    </TraceCollapsibleContent>
                  </TraceCollapsible>
                )
              })}
            </Trace>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
    </div>
  )
}
