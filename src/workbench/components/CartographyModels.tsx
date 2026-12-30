import { hostModel } from "../lib/workbench-cartography"
import { ModelSelector } from "../ui/ai-elements/model-selector"
import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { useStore } from "zustand"
import i18n from "../i18n"
import {
  IconAdjustments,
  IconChevronDown,
  IconPlus,
  IconCheck,
  IconTrash,
  IconPencil,
  IconLock,
  IconLoader2,
  IconArrowLeft,
} from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { Switch } from "../ui/components/switch"
import { Checkbox } from "../ui/components/checkbox"
import { Radio, RadioGroup } from "../ui/components/radio-group"
import { InputNumber } from "../ui/components/input-number"
import { Input } from "../ui/components/input"
import { Select } from "../ui/components/select"
import {
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "../ui/components/dropdown-menu"
import { useConfirm } from "../ui/components/confirm-dialog"
import { defaultTokenLimits, endpoint, testModelConnection } from "../lib/ai-client"
import type { CartographySession, ModelProfile } from "../lib/store/cartography-session"

const providers = { openai: "OpenAI", anthropic: "Anthropic" }
const defaults = { openai: "https://api.openai.com/v1", anthropic: "https://api.anthropic.com/v1" }
const standardLevels = ["low", "medium", "high"].map(value => ({ label: value, value }))
function levelName(p: ModelProfile) {
  return p.reasoningIndex === undefined ? undefined : p.reasoningLevels?.[p.reasoningIndex]?.label
}

function blank(): ModelProfile {
  return {
    id: crypto.randomUUID(),
    name: "",
    protocol: "openai",
    endpoint: defaults.openai,
    apiKey: "",
    model: "",
    requiresKey: false,
  }
}
function validateProfile(draft: ModelProfile) {
  const model = draft.model.trim()
  const name = draft.name.trim() || model
  const apiKey = draft.apiKey.trim()
  const profile = {
    ...draft,
    reasoningLevels: draft.reasoningLevels?.map(({ label, value }) => ({ label: label.trim(), value: value.trim() })),
    name,
    model,
    apiKey,
    endpoint: draft.endpoint.trim(),
    requiresKey: !!apiKey,
  }
  const url = new URL(endpoint(profile))
  if (!model) throw Error(i18n.t("Enter a model name"))
  if (!apiKey && ["api.openai.com", "api.anthropic.com"].includes(url.hostname))
    throw Error(i18n.t("Official endpoints require an API key"))
  for (const n of [draft.contextWindow, draft.maxOutputTokens])
    if (n !== undefined && (!Number.isSafeInteger(n) || n <= 0)) throw Error(i18n.t("Token count must be a positive integer"))
  if ((draft.maxOutputTokens ?? defaultTokenLimits.maxOutputTokens) >= (draft.contextWindow ?? defaultTokenLimits.contextWindow))
    throw Error(i18n.t("Max output tokens must be less than the context window"))
  if (draft.textInput === false && draft.imageInput === false) throw Error(i18n.t("Select at least one input type"))
  const levels = profile.reasoningLevels ?? []
  if (draft.reasoningIndex !== undefined && !levels[draft.reasoningIndex]) throw Error(i18n.t("Select a reasoning level"))
  if (levels.some(l => !l.label || !l.value)) throw Error(i18n.t("Enter both reasoning level label and API parameter value"))
  if (new Set(levels.map(l => l.label)).size !== levels.length || new Set(levels.map(l => l.value)).size !== levels.length)
    throw Error(i18n.t("Reasoning level labels and API parameter values must be unique"))
  return profile
}

type Props = { session: CartographySession }
function activate(session: CartographySession, p: ModelProfile) {
  const { profiles, setProfiles } = session.getState()
  setProfiles([p, ...profiles.filter((o) => o.id !== p.id)], p.requiresKey && !p.apiKey)
}
export function useHostModels(session: CartographySession) {
  const { service, lifetime } = session
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<"loading" | "failed" | "empty" | "ready">(service ? "loading" : "ready")
  const retry = () => setAttempt(value => value + 1)
  useEffect(() => {
    if (!service || !session.isCurrent()) return
    const request = new AbortController()
    const signal = AbortSignal.any([request.signal, lifetime.signal])
    async function load(host: NonNullable<CartographySession["service"]>) {
      setStatus("loading")
      try {
        const models = await host.listModels(signal)
        if (signal.aborted || !session.isCurrent()) return
        const { profiles, setProfiles } = session.getState()
        const active = profiles[0]?.id
        const next = models.map(model => hostModel(host, model))
        const selected = next.findIndex(profile => profile.id === active)
        if (selected > 0) next.unshift(...next.splice(selected, 1))
        setProfiles(next)
        setStatus(next.length ? "ready" : "empty")
      } catch {
        if (!signal.aborted) setStatus("failed")
      }
    }
    void load(service)
    return () => request.abort()
  }, [session, service, lifetime, attempt])
  async function manage() {
    if (!service) return
    try {
      await service.openSettings?.()
      if (!lifetime.signal.aborted) retry()
    } catch {
      setStatus("failed")
    }
  }
  return { status, retry, manage: service?.openSettings ? manage : undefined }
}

export function ModelPicker({ session, busy, models }: Props & {
  busy: boolean
  models?: ReturnType<typeof useHostModels>
}) {
  const { t } = useTranslation()
  const profiles = useStore(session, (s) => s.profiles)
  const current = profiles[0]
  const status = models?.status ?? "ready"
  const manage = session.service ? models?.manage : () => session.setState({ settings: true })
  if (status === "loading") return <span role="status">{t("Loading models…")}</span>
  if (status !== "ready")
    return (
      <>
        <Button variant="ghost" size="sm-compact" disabled={busy} onClick={models?.retry}>
          {status === "failed" ? t("Failed to load models, retry") : t("No models available, refresh")}
        </Button>
        {manage && <Button variant="ghost" size="sm-compact" disabled={busy} onClick={manage}>{t("Manage models")}</Button>}
      </>
    )
  if (!current && !manage) return null
  if (!current)
    return (
      <Button variant="ghost" size="sm-compact" className="ms-auto" disabled={busy} onClick={manage}>
        {t("Configure AI model")}
        <IconChevronDown />
      </Button>
    )
  return (
    <ModelSelector
      align="end"
      className="ms-auto"
      disabled={busy}
      labels={{ title: t("Switch model") }}
      models={profiles.map(p => ({ id: p.id, name: session.service ? p.name : p.model }))}
      value={current.id}
      suffix={levelName(current) && <span className="max-w-16 truncate text-muted-foreground">{levelName(current)}</span>}
      onValueChange={id => {
        const profile = profiles.find(p => p.id === id)
        if (profile) activate(session, profile)
      }}
    >
      {current.reasoningIndex !== undefined && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t("Reasoning level")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={String(current.reasoningIndex)}
              onValueChange={index => activate(session, { ...current, reasoningIndex: Number(index) })}
            >
              {current.reasoningLevels?.map(({ label }, i) => (
                <DropdownMenuRadioItem key={label} value={String(i)} closeOnClick>
                  <span className="truncate">{label}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
        </>
      )}
      {manage && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={manage}>
            <IconAdjustments />
            {t("Manage models")}
          </DropdownMenuItem>
        </>
      )}
    </ModelSelector>
  )
}

export function ModelSettings({ session }: Props) {
  const { t } = useTranslation()
  const { profiles, setProfiles, temporary } = useStore(session)
  const current = profiles[0]
  const [draft, setDraft] = useState<ModelProfile | null>(() =>
    !current ? blank() : current.requiresKey && !current.apiKey ? current : null,
  )
  const [error, setError] = useState("")
  const [connection, setConnection] = useState<"idle" | "testing" | "success">("idle")
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const confirm = useConfirm()
  const close = () => session.setState({ settings: false })
  const edit = (profile: ModelProfile | null) => {
    pending.current?.abort()
    pending.current = null
    setConnection("idle")
    setDraft(profile)
    setError("")
  }
  const cancel = () => (draft && current ? edit(null) : close())
  const existing = profiles.find((p) => p.id === draft?.id)
  async function testConnection() {
    if (!draft || pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setError("")
    setConnection("testing")
    try {
      const profile = validateProfile(draft)
      await testModelConnection(profile, controller.signal)
      if (!controller.signal.aborted) setConnection("success")
    } catch (e) {
      if (controller.signal.aborted) return
      setConnection("idle")
      setError(e instanceof TypeError ? t("Check the service endpoint") : e instanceof Error ? e.message : t("Test failed"))
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }
  async function save() {
    if (!draft || pending.current) return
    try {
      const profile = validateProfile(draft)
      const { name } = profile
      if (profiles.some((p) => p.id !== profile.id && p.name === name))
        throw Error(t("Profile name already exists. Choose a different name."))
      if (
        existing &&
        (existing.endpoint !== profile.endpoint ||
          existing.model !== profile.model ||
          existing.protocol !== profile.protocol) &&
        !(await confirm({
          title: t("Change model or service?"),
          description: t("Existing local conversations for this profile will be deleted. To keep them, add a separate profile."),
          confirmText: t("Change and clear"),
          cancelText: t("Cancel"),
        }))
      )
        return
      activate(session, profile)
    } catch (e) {
      setError(e instanceof TypeError ? t("Check the service endpoint") : e instanceof Error ? e.message : t("Check the configuration"))
    }
  }
  return (
    <div className="flex min-h-0 flex-col gap-4 overflow-auto p-4 text-body-sm">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon-sm" aria-label={t("Back")} onClick={cancel}>
          <IconArrowLeft />
        </Button>
        <h3 className="m-0! text-body-lg-medium">
          {draft ? (existing ? t("Edit model") : t("Add model")) : t("AI model settings")}
        </h3>
        {!draft && (
          <Button size="sm" className="ms-auto" onClick={() => edit(blank())}>
            <IconPlus />
            {t("Add model")}
          </Button>
        )}
      </div>
      {draft ? (
        <form
          className="grid min-w-0 gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="grid gap-1">
            <span>{t("Provider type")}</span>
            <Select
              aria-label={t("Provider type")}
              value={draft.protocol}
              onValueChange={(value) => {
                const protocol = value === "anthropic" ? "anthropic" : "openai"
                if (protocol !== draft.protocol)
                  edit({
                    ...draft,
                    protocol,
                    endpoint: defaults[protocol],
                    model: "",
                    apiKey: "",
                    requiresKey: false,
                  })
              }}
            >
              <Select.Item value="openai">OpenAI</Select.Item>
              <Select.Item value="anthropic">Anthropic</Select.Item>
            </Select>
          </div>
          <label className="grid gap-1">
            {t("Profile name")}
            <Input
              placeholder={t("Optional, defaults to model name")}
              value={draft.name}
              onChange={(e) => edit({ ...draft, name: e.target.value })}
            />
          </label>
          <label className="grid gap-1">
            {t("Service endpoint")}
            <Input
              type="url"
              placeholder={defaults[draft.protocol]}
              value={draft.endpoint}
              onChange={(e) => edit({ ...draft, endpoint: e.target.value, apiKey: "", requiresKey: false })}
            />
          </label>
          <label className="grid gap-1">
            {t("Model name")}
            <Input
              placeholder={draft.protocol === "openai" ? t("e.g. gpt-4.1") : t("e.g. claude-sonnet-4-6")}
              value={draft.model}
              onChange={(e) => edit({ ...draft, model: e.target.value })}
            />
          </label>
          <label className="grid gap-1">
            API Key
            <Input
              type="password"
              autoComplete="off"
              placeholder={draft.requiresKey ? t("Re-enter API key") : t("Leave blank for keyless proxy")}
              value={draft.apiKey}
              onChange={(e) => edit({ ...draft, apiKey: e.target.value })}
            />
          </label>
          {/^https?:\/\//i.test(draft.name.trim()) && (
            <span className="text-muted-foreground">{t("Profile name is for display only. Make sure the API URL is entered in \"Service endpoint\".")}</span>
          )}
          <Capabilities profile={draft} edit={edit} />
          {connection === "success" && (
            <div role="status" className="flex items-center gap-1 text-primary">
              <IconCheck className="size-4" /> {t("Connected successfully. Model responded.")}
            </div>
          )}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={cancel}>
              {t("Cancel")}
            </Button>
            <Button type="button" variant="outline" disabled={connection === "testing"} onClick={testConnection}>
              {connection === "testing" && <IconLoader2 className="motion-safe:animate-spin" />}
              {connection === "testing" ? t("Testing…") : t("Test connection")}
            </Button>
            <Button type="submit" className="flex-1" disabled={connection === "testing"}>
              {t("Use this model")}
            </Button>
          </div>
        </form>
      ) : (
        <div className="grid gap-2">
          {profiles.map((p) => (
            <div key={p.id} className="flex min-w-0 items-center gap-1 rounded-lg border border-border p-2">
              <Button
                variant="ghost"
                size="item"
                className="min-w-0 flex-1 justify-start text-start"
                onClick={() => activate(session, p)}
              >
                <span className="grid min-w-0">
                  <span className="truncate text-body-md-strong">{p.name}</span>
                  <span className="truncate text-body-sm text-muted-foreground">
                    {providers[p.protocol]} · {p.model}
                  </span>
                </span>
                {current.id === p.id && <IconCheck className="ms-auto text-primary" />}
              </Button>
              <Button size="icon-sm" variant="ghost" aria-label={t("Edit {{name}}", { name: p.name })} onClick={() => edit(p)}>
                <IconPencil />
              </Button>
              <Button
                size="icon-sm"
                variant="destructive-ghost"
                aria-label={t("Delete {{name}}", { name: p.name })}
                onClick={async () => {
                  if (
                    await confirm({
                      title: t("Delete model profile?"),
                      description: t("This will remove \"{{name}}\" and its conversation history.", { name: p.name }),
                      confirmText: t("Delete"),
                      cancelText: t("Cancel"),
                    })
                  ) {
                    const next = profiles.filter((o) => o.id !== p.id)
                    setProfiles(next, true)
                    if (!next.length) edit(blank())
                  }
                }}
              >
                <IconTrash />
              </Button>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-start gap-2 rounded-md bg-muted p-3 text-muted-foreground">
        <IconLock className="size-4 shrink-0" />
        <span>
          {temporary ? t("This browser cannot save profiles.") : t("Profiles are saved in this browser.")}{" "}
          {t("API keys are kept in memory for this page only and must be re-entered after reload. Use trusted services that support tool calling.")}
          {draft && " " + t("Testing sends a short request to the endpoint and may incur minor charges.")}
        </span>
      </div>
    </div>
  )
}

function Capabilities({ profile, edit }: { profile: ModelProfile; edit: (p: ModelProfile) => void }) {
  const { t } = useTranslation()
  const { reasoningLevels: levels = standardLevels, reasoningIndex: selected } = profile
  const update = (patch: Partial<ModelProfile>) => edit({ ...profile, ...patch })
  const add = (value: string) => update({ reasoningLevels: [...levels, { label: value, value }] })
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {(["contextWindow", "maxOutputTokens"] as const).map(key => {
          const label = key === "contextWindow" ? t("Context window") : t("Max output tokens")
          return (
            <div key={key} className="grid gap-1">
              <span>{label}</span>
              <InputNumber
                aria-label={label}
                min={1}
                format={{ useGrouping: false, maximumFractionDigits: 0 }}
                placeholder={String(defaultTokenLimits[key])}
                decrementLabel={t("Decrease {{label}}", { label })}
                incrementLabel={t("Increase {{label}}", { label })}
                value={profile[key] ?? null}
                onValueChange={value => update({ [key]: value ?? undefined })}
              />
            </div>
          )
        })}
        <span className="col-span-2 text-muted-foreground">
          {t("Leave blank to use app defaults ({{contextWindow}} context, {{maxOutputTokens}} max output). History is automatically compacted via the current model at 80% usage, which may incur charges. Adjust to match your model's limits.", {
            contextWindow: defaultTokenLimits.contextWindow,
            maxOutputTokens: defaultTokenLimits.maxOutputTokens,
          })}
        </span>
      </div>
      <div className="flex items-center gap-4">
        {t("Input types")}
        {(["textInput", "imageInput"] as const).map(key => (
          <label key={key} className="flex items-center gap-2">
            <Checkbox checked={profile[key] !== false} onCheckedChange={checked => update({ [key]: checked })} />
            {key === "textInput" ? t("Text") : t("Image")}
          </label>
        ))}
      </div>
      <div className="grid gap-2 border-t border-border pt-3">
        <label className="flex items-center justify-between">
          {t("Reasoning level")}
          <Switch aria-label={t("Reasoning level")} checked={selected !== undefined} onCheckedChange={enabled => {
            const next = levels.filter(l => l.label.trim() && l.value.trim())
            const available = next.length ? next : standardLevels
            update({
              reasoningLevels: available,
              reasoningIndex: enabled ? Math.max(0, available.findIndex(l => l.value === "medium")) : undefined,
            })
          }} />
        </label>
        {selected !== undefined && (
          <>
            <span className="text-muted-foreground">{t("Choose the default level. Switching in conversation updates this automatically.")}</span>
            <div className="flex gap-2 ps-6 pe-9 text-muted-foreground">
              <span className="flex-1">{t("Level")}</span><span className="flex-1">{t("API parameter value")}</span>
            </div>
            <RadioGroup aria-label={t("Current reasoning level")} value={selected} onValueChange={value => update({ reasoningIndex: Number(value) })}>
              {levels.map((level, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Radio value={i} aria-label={t("Select level {{index}}", { index: i + 1 })} />
                  {(["label", "value"] as const).map(key => (
                    <Input key={key} className="min-w-0 flex-1" value={level[key]}
                      aria-label={key === "label" ? t("Level {{index}}", { index: i + 1 }) : t("API parameter value {{index}}", { index: i + 1 })}
                      onChange={e => update({
                        reasoningLevels: levels.map((l, j) => j === i ? { ...l, [key]: e.target.value } : l),
                      })} />
                  ))}
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={t("Delete level {{index}}", { index: i + 1 })}
                    disabled={levels.length === 1} onClick={() => update({
                      reasoningLevels: levels.filter((_, j) => j !== i),
                      reasoningIndex: selected === i ? 0 : selected > i ? selected - 1 : selected,
                    })}>
                    <IconTrash />
                  </Button>
                </div>
              ))}
            </RadioGroup>
            <div className="flex flex-wrap gap-1">
              {["xhigh", "max", ""].filter(v => !v || !levels.some(l => l.value === v)).map(v => (
                <Button key={v} type="button" variant="outline" size="sm" onClick={() => add(v)}>
                  <IconPlus />{v || t("Custom")}
                </Button>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  )
}
