import { useState } from "react"
import { useStore } from "zustand"
import {
  IconAdjustments,
  IconChevronDown,
  IconPlus,
  IconCheck,
  IconTrash,
  IconPencil,
  IconLock,
  IconArrowLeft,
} from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { Input } from "../ui/components/input"
import { Select } from "../ui/components/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "../ui/components/dropdown-menu"
import { useConfirm } from "../ui/components/confirm-dialog"
import { endpoint } from "../lib/ai-client"
import type { CartographySession, ModelProfile } from "../lib/store/cartography-session"

const providers = { openai: "OpenAI", anthropic: "Anthropic" }
const defaults = { openai: "https://api.openai.com/v1", anthropic: "https://api.anthropic.com/v1" }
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
type Props = { session: CartographySession }
function activate(session: CartographySession, p: ModelProfile) {
  const { profiles, setProfiles } = session.getState()
  setProfiles([p, ...profiles.filter((o) => o.id !== p.id)], p.requiresKey && !p.apiKey)
}
export function ModelPicker({ session, busy }: Props & { busy: boolean }) {
  const profiles = useStore(session, (s) => s.profiles)
  const current = profiles[0]
  const manage = () => session.setState({ settings: true })
  if (!current)
    return (
      <Button variant="ghost" size="sm-compact" className="ms-auto" disabled={busy} onClick={manage}>
        配置 AI 模型
        <IconChevronDown />
      </Button>
    )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={busy}
        render={
          <Button
            variant="ghost"
            size="sm-compact"
            className="ms-auto min-w-0"
            aria-label="切换模型"
            title={current.name}
          />
        }
      >
        <span className="truncate">{current.name}</span>
        <IconChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="end" className="w-60">
        {profiles.map((p) => (
          <DropdownMenuItem key={p.id} onClick={() => activate(session, p)}>
            <span className="grid min-w-0 flex-1">
              <span className="truncate">{p.name}</span>
              <span className="truncate text-body-sm text-muted-foreground">
                {providers[p.protocol]} · {p.model}
              </span>
            </span>
            {p.id === current.id && <IconCheck />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={manage}>
          <IconAdjustments />
          管理模型
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function ModelSettings({ session }: Props) {
  const { profiles, setProfiles, temporary } = useStore(session)
  const current = profiles[0]
  const [draft, setDraft] = useState<ModelProfile | null>(() =>
    !current ? blank() : current.requiresKey && !current.apiKey ? current : null,
  )
  const [error, setError] = useState("")
  const confirm = useConfirm()
  const close = () => session.setState({ settings: false })
  const edit = (profile: ModelProfile | null) => {
    setDraft(profile)
    setError("")
  }
  const cancel = () => (draft && current ? edit(null) : close())
  const existing = profiles.find((p) => p.id === draft?.id)
  async function save() {
    if (!draft) return
    try {
      const model = draft.model.trim()
      const name = draft.name.trim() || model
      const apiKey = draft.apiKey.trim()
      const profile = {
        ...draft,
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
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={cancel}>
              取消
            </Button>
            <Button type="submit" className="flex-1">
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
        </span>
      </div>
    </div>
  )
}
