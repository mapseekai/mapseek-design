import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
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
  const { t } = useTranslation()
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
      <ContextTrigger size="sm-compact" aria-label={t("Context usage {{percent}}", { percent: label })} onClick={() => setOpen(true)} />
      <ContextContent side="top" className="w-72">
        <ContextContentHeader />
        <ContextContentBody className="max-h-80 overflow-auto">
          <span className="text-body-sm-medium">
            {t(
              measured ? "Last request measured · {{used}} / {{total}} tokens" : "Estimated context · {{used}} / {{total}} tokens",
              { used: used?.toLocaleString() ?? "…", total: total.toLocaleString() },
            )}
          </span>
          {latest && (
            <>
              <span className="text-body-sm-medium">
                {t(latest.estimated ? "{{label}} · Estimated" : "{{label}} · Reported", { label: latest.label })}
              </span>
              <ContextInputUsage label={t("Input")} />
              <ContextOutputUsage label={t("Output")} />
              <ContextReasoningUsage label={t("Reasoning")} />
              <ContextCacheUsage label={t("Cache hits")} />
              <span className="text-body-sm-medium">
                {t(
                  steps.some(s => s.estimated) ? "Conversation total · ~{{tokens}} tokens" : "Conversation total · {{tokens}} tokens",
                  { tokens: cumulative.toLocaleString() },
                )}
              </span>
            </>
          )}
          <p className="text-body-sm text-muted-foreground">
            {t("Includes system prompts and map tools. Automatically compacts before sending when usage reaches 80% or cannot reserve {{reserve}} output tokens. Compaction calls the current model, may incur charges, and keeps the original conversation.", {
              reserve: reserve.toLocaleString(),
            })}
          </p>
          {summary && (
            <details className="text-body-sm">
              <summary className="cursor-pointer">{t("View context summary")}</summary>
              <div className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap break-words">{summary}</div>
            </details>
          )}
        </ContextContentBody>
        <ContextContentFooter>
          <Button size="sm" className="w-full" variant="outline" disabled={disabled || !available || needsKey}
            onClick={() => { setOpen(false); onCompact() }}>
            <IconArrowsMinimize />
            {needsKey ? t("Enter API key first") : !available ? t("No messages to compact") : t("Compact context manually")}
          </Button>
        </ContextContentFooter>
      </ContextContent>
    </Context>
  )
}
