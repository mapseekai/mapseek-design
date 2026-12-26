import { useEffect, useState } from "react"
import { useStore } from "zustand"
import { IconArrowsMinimize } from "@tabler/icons-react"
import { mapPrompt, type CartographySession } from "../lib/store/cartography-session"
import { defaultTokenLimits } from "../lib/ai-client"
import { Button } from "../ui/components/button"
import {
  ContextInputUsage, ContextOutputUsage, ContextReasoningUsage, ContextCacheUsage,
  Context, ContextTrigger, ContextContent, ContextContentHeader, ContextContentBody, ContextContentFooter,
} from "../ui/ai-elements/context"

export function ContextMeter({ session, disabled, live, onCompact }: {
  session: CartographySession
  disabled: boolean
  live?: number
  onCompact: () => void
}) {
  const { messages, profiles, images, notes, picked, prompt } = useStore(session)
  const config = profiles[0]
  const [estimate, setEstimate] = useState<number>()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!config || live !== undefined) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const { contextHistory, measure } = await import("../lib/ai-context")
        if (cancelled) return
        const input = contextHistory(messages)
        const content = mapPrompt({ notes, picked }, prompt)
        if (content || images.length) input.push({ role: "user", content, images })
        setEstimate(measure(config, input).used)
      } catch {
        if (!cancelled) setEstimate(undefined)
      }
    }, 120)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [config, messages, images, notes, picked, prompt, live])
  if (!config) return null
  const reports = messages.flatMap(m => [...(m.report ? [m.report] : []), ...(m.compression ? [m.compression] : [])])
  const steps = reports.flatMap(r => r.steps)
  const latest = steps.at(-1)
  const measured = !disabled && !prompt && !images.length && !notes.length && !picked &&
    !messages.at(-1)?.summary && latest?.main && !latest.estimated
  const used = measured && latest ? latest.totalTokens : live ?? estimate
  const cumulative = steps.reduce((sum, s) => sum + s.totalTokens, 0)
  const total = config.contextWindow ?? defaultTokenLimits.contextWindow
  const reserve = config.maxOutputTokens ?? defaultTokenLimits.maxOutputTokens
  const percent = used === undefined ? 0 : Math.floor(used / total * 100)
  const label = used === undefined ? "…" : percent + "%"
  const needsKey = config.requiresKey && !config.apiKey
  const available = messages.length > 0 && !messages.at(-1)?.summary
  const summary = messages.find(m => m.summary)?.summary
  return (
    <Context usage={latest} usedTokens={used ?? 0} maxTokens={total} modelId={config.model} open={open} onOpenChange={setOpen}>
      <ContextTrigger size="sm-compact" aria-label={"上下文使用比例 " + label} onClick={() => setOpen(true)} />
      <ContextContent side="top" className="w-72">
        <ContextContentHeader />
        <ContextContentBody className="max-h-80 overflow-auto">
          <span className="text-body-sm-medium">{measured ? "上次请求实测" : "预计上下文"} · {used?.toLocaleString() ?? "…"} / {total.toLocaleString()} tokens</span>
          {latest && (
            <>
              <span className="text-body-sm-medium">{latest.label} · {latest.estimated ? "估算" : "服务返回"}</span>
              <ContextInputUsage label="输入" />
              <ContextOutputUsage label="输出" />
              <ContextReasoningUsage label="其中思考" />
              <ContextCacheUsage label="其中缓存命中" />
              <span className="text-body-sm-medium">
                对话累计 · {steps.some(s => s.estimated) && "约 "}{cumulative.toLocaleString()} tokens
              </span>
            </>
          )}
          <p className="text-body-sm text-muted-foreground">
            包含系统提示和地图工具。达到 80% 或不足以预留 {reserve.toLocaleString()} 个输出 token 时，发送请求前自动压缩。
            压缩会调用当前模型，可能产生费用，原对话保留。
          </p>
          {summary && (
            <details className="text-body-sm">
              <summary className="cursor-pointer">查看上下文摘要</summary>
              <div className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap break-words">{summary}</div>
            </details>
          )}
        </ContextContentBody>
        <ContextContentFooter>
          <Button size="sm" className="w-full" variant="outline" disabled={disabled || !available || needsKey}
            onClick={() => { setOpen(false); onCompact() }}>
            <IconArrowsMinimize />
            {needsKey ? "请先填写 API Key" : !available ? "暂无可压缩的消息" : "手动压缩上下文"}
          </Button>
        </ContextContentFooter>
      </ContextContent>
    </Context>
  )
}
