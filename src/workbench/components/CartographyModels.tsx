import { hostModel } from "../lib/workbench-cartography"
import { ModelSelector } from "../ui/ai-elements/model-selector"
import { useEffect, useRef, useState } from "react"
import { useStore } from "zustand"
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
  if (!model) throw Error("请填写模型名称")
  if (!apiKey && ["api.openai.com", "api.anthropic.com"].includes(url.hostname))
    throw Error("官方服务需要填写 API Key")
  for (const n of [draft.contextWindow, draft.maxOutputTokens])
    if (n !== undefined && (!Number.isSafeInteger(n) || n <= 0)) throw Error("Token 数必须是正整数")
  if ((draft.maxOutputTokens ?? defaultTokenLimits.maxOutputTokens) >= (draft.contextWindow ?? defaultTokenLimits.contextWindow))
    throw Error("最大输出 token 数应小于上下文窗口")
  if (draft.textInput === false && draft.imageInput === false) throw Error("请至少选择一种输入类型")
  const levels = profile.reasoningLevels ?? []
  if (draft.reasoningIndex !== undefined && !levels[draft.reasoningIndex]) throw Error("请选择思考等级")
  if (levels.some(l => !l.label || !l.value)) throw Error("请填写思考等级和 API 参数值")
  if (new Set(levels.map(l => l.label)).size !== levels.length || new Set(levels.map(l => l.value)).size !== levels.length)
    throw Error("思考等级和 API 参数值不能重复")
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
  const profiles = useStore(session, (s) => s.profiles)
  const current = profiles[0]
  const status = models?.status ?? "ready"
  const manage = session.service ? models?.manage : () => session.setState({ settings: true })
  if (status === "loading") return <span role="status">正在加载模型…</span>
  if (status !== "ready")
    return (
      <>
        <Button variant="ghost" size="sm-compact" disabled={busy} onClick={models?.retry}>
          {status === "failed" ? "加载模型失败，重试" : "暂无模型，刷新"}
        </Button>
        {manage && <Button variant="ghost" size="sm-compact" disabled={busy} onClick={manage}>管理模型</Button>}
      </>
    )
  if (!current && !manage) return null
  if (!current)
    return (
      <Button variant="ghost" size="sm-compact" className="ms-auto" disabled={busy} onClick={manage}>
        配置 AI 模型
        <IconChevronDown />
      </Button>
    )
  return (
    <ModelSelector
      align="end"
      className="ms-auto"
      disabled={busy}
      labels={{ title: "切换模型" }}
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
            <DropdownMenuLabel>思考等级</DropdownMenuLabel>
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
            管理模型
          </DropdownMenuItem>
        </>
      )}
    </ModelSelector>
  )
}

export function ModelSettings({ session }: Props) {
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
      setError(e instanceof TypeError ? "请检查服务地址" : e instanceof Error ? e.message : "测试失败")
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
        throw Error("配置名称已存在，请另取名称")
      if (
        existing &&
        (existing.endpoint !== profile.endpoint ||
          existing.model !== profile.model ||
          existing.protocol !== profile.protocol) &&
        !(await confirm({
          title: "更换模型或服务？",
          description: "此配置原有的本地对话将被删除。如需保留，请另外添加一套配置。",
          confirmText: "更换并清除",
          cancelText: "取消",
        }))
      )
        return
      activate(session, profile)
    } catch (e) {
      setError(e instanceof TypeError ? "请检查服务地址" : e instanceof Error ? e.message : "请检查配置")
    }
  }
  return (
    <div className="flex min-h-0 flex-col gap-4 overflow-auto p-4 text-body-sm">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon-sm" aria-label="返回" onClick={cancel}>
          <IconArrowLeft />
        </Button>
        <h3 className="m-0! text-body-lg-medium">
          {draft ? (existing ? "编辑模型" : "添加模型") : "AI 模型设置"}
        </h3>
        {!draft && (
          <Button size="sm" className="ms-auto" onClick={() => edit(blank())}>
            <IconPlus />
            添加模型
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
            <span>服务类型</span>
            <Select
              aria-label="服务类型"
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
            配置名称
            <Input
              placeholder="可选，默认使用模型名称"
              value={draft.name}
              onChange={(e) => edit({ ...draft, name: e.target.value })}
            />
          </label>
          <label className="grid gap-1">
            服务地址
            <Input
              type="url"
              placeholder={defaults[draft.protocol]}
              value={draft.endpoint}
              onChange={(e) => edit({ ...draft, endpoint: e.target.value, apiKey: "", requiresKey: false })}
            />
          </label>
          <label className="grid gap-1">
            模型名称
            <Input
              placeholder={draft.protocol === "openai" ? "例如 gpt-4.1" : "例如 claude-sonnet-4-6"}
              value={draft.model}
              onChange={(e) => edit({ ...draft, model: e.target.value })}
            />
          </label>
          <label className="grid gap-1">
            API Key
            <Input
              type="password"
              autoComplete="off"
              placeholder={draft.requiresKey ? "请重新输入密钥" : "免密代理可留空"}
              value={draft.apiKey}
              onChange={(e) => edit({ ...draft, apiKey: e.target.value })}
            />
          </label>
          {/^https?:\/\//i.test(draft.name.trim()) && (
            <span className="text-muted-foreground">配置名称只用于显示，请确认 API 地址已填在「服务地址」中。</span>
          )}
          <Capabilities profile={draft} edit={edit} />
          {connection === "success" && (
            <div role="status" className="flex items-center gap-1 text-primary">
              <IconCheck className="size-4" /> 连接成功，模型已响应。
            </div>
          )}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={cancel}>
              取消
            </Button>
            <Button type="button" variant="outline" disabled={connection === "testing"} onClick={testConnection}>
              {connection === "testing" && <IconLoader2 className="motion-safe:animate-spin" />}
              {connection === "testing" ? "测试中…" : "测试连接"}
            </Button>
            <Button type="submit" className="flex-1" disabled={connection === "testing"}>
              使用此模型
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
              <Button size="icon-sm" variant="ghost" aria-label={"编辑 " + p.name} onClick={() => edit(p)}>
                <IconPencil />
              </Button>
              <Button
                size="icon-sm"
                variant="destructive-ghost"
                aria-label={"删除 " + p.name}
                onClick={async () => {
                  if (
                    await confirm({
                      title: "删除模型配置？",
                      description: "将移除「" + p.name + "」及其对话记录。",
                      confirmText: "删除",
                      cancelText: "取消",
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
          {temporary ? "当前浏览器无法保存配置。" : "配置保存在当前浏览器。"}
          密钥仅在本页使用，刷新后需重新输入。请使用可信且支持工具调用的服务。
          {draft && "测试会向服务地址发送一条简短请求，可能产生少量费用。"}
        </span>
      </div>
    </div>
  )
}

function Capabilities({ profile, edit }: { profile: ModelProfile; edit: (p: ModelProfile) => void }) {
  const { reasoningLevels: levels = standardLevels, reasoningIndex: selected } = profile
  const update = (patch: Partial<ModelProfile>) => edit({ ...profile, ...patch })
  const add = (value: string) => update({ reasoningLevels: [...levels, { label: value, value }] })
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {(["contextWindow", "maxOutputTokens"] as const).map(key => {
          const label = key === "contextWindow" ? "上下文窗口" : "最大输出 token 数"
          return (
            <div key={key} className="grid gap-1">
              <span>{label}</span>
              <InputNumber
                aria-label={label}
                min={1}
                format={{ useGrouping: false, maximumFractionDigits: 0 }}
                placeholder={String(defaultTokenLimits[key])}
                decrementLabel={"减少" + label}
                incrementLabel={"增加" + label}
                value={profile[key] ?? null}
                onValueChange={value => update({ [key]: value ?? undefined })}
              />
            </div>
          )
        })}
        <span className="col-span-2 text-muted-foreground">
          留空时按应用默认值计算，上下文 {defaultTokenLimits.contextWindow}，最大输出 {defaultTokenLimits.maxOutputTokens}。
          使用达到 80% 时自动调用当前模型压缩历史，可能产生费用。请按模型限制调整。
        </span>
      </div>
      <div className="flex items-center gap-4">
        输入类型
        {(["textInput", "imageInput"] as const).map(key => (
          <label key={key} className="flex items-center gap-2">
            <Checkbox checked={profile[key] !== false} onCheckedChange={checked => update({ [key]: checked })} />
            {key === "textInput" ? "文本" : "图片"}
          </label>
        ))}
      </div>
      <div className="grid gap-2 border-t border-border pt-3">
        <label className="flex items-center justify-between">
          思考等级
          <Switch aria-label="思考等级" checked={selected !== undefined} onCheckedChange={enabled => {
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
            <span className="text-muted-foreground">选中要使用的默认档位。在对话中切换时会同步更新。</span>
            <div className="flex gap-2 ps-6 pe-9 text-muted-foreground">
              <span className="flex-1">档位</span><span className="flex-1">API 参数值</span>
            </div>
            <RadioGroup aria-label="当前思考等级" value={selected} onValueChange={value => update({ reasoningIndex: Number(value) })}>
              {levels.map((level, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Radio value={i} aria-label={"选择档位 " + (i + 1)} />
                  {(["label", "value"] as const).map(key => (
                    <Input key={key} className="min-w-0 flex-1" value={level[key]}
                      aria-label={(key === "label" ? "档位 " : "API 参数值 ") + (i + 1)}
                      onChange={e => update({
                        reasoningLevels: levels.map((l, j) => j === i ? { ...l, [key]: e.target.value } : l),
                      })} />
                  ))}
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={"删除档位 " + (i + 1)}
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
                  <IconPlus />{v || "自定义"}
                </Button>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  )
}
