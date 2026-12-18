import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useStore } from "zustand"
import { IconCamera, IconPaperclip, IconSend, IconSettings, IconSparkles, IconX } from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { Input } from "../ui/components/input"
import { Select } from "../ui/components/select"
import { Textarea } from "../ui/components/textarea"
import { useConfirm } from "../ui/components/confirm-dialog"
import {
  endpoint,
  profiles,
  runCartography,
  type AIConfig,
  type AIProfile,
  type AIMessage,
} from "../lib/ai-client"
import { cartographyTools, toolLabels, type Cartography } from "../lib/ai-cartography"
import { MAX_IMAGES, captureMap, readMapImage, type MapImage } from "../lib/ai-map-runtime"
import { emptyConversation, type CartographySession } from "../lib/store/cartography-session"

function failure(error: unknown) {
  if (error instanceof TypeError || error instanceof SyntaxError)
    return "无法连接 AI 服务，请核对地址、跨域设置和响应格式。"
  if (error instanceof Error && error.name === "TimeoutError") return "请求超时，请稍后重试。"
  return error instanceof Error ? error.message.slice(0, 400) : "AI 服务不可用"
}

function ModelSettings({ session }: { session: CartographySession }) {
  const { config, messages } = useStore(session)
  const [draft, setDraft] = useState(config)
  const [items, setItems] = useState<AIProfile[]>([])
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const gateway = draft.protocol === "muse"
  function update(patch: Partial<AIConfig>) {
    controller.current?.abort()
    setError("")
    setLoading(false)
    if ("endpoint" in patch || "protocol" in patch || "apiKey" in patch) setItems([])
    setDraft({ ...draft, ...patch })
  }
  async function loadProfiles() {
    const request = (controller.current = new AbortController())
    setLoading(true)
    setError("")
    try {
      const list = await profiles(draft, request.signal)
      if (request.signal.aborted) return
      if (!list.length) throw new Error("网关未配置模型")
      setItems(list)
      setDraft({ ...draft, model: list[0].id })
    } catch (e) {
      if (!request.signal.aborted) setError(failure(e))
    } finally {
      if (!request.signal.aborted) setLoading(false)
    }
  }
  function save() {
    try {
      endpoint(draft, "chat")
      if (!draft.model.trim()) throw new Error("请填写模型或选择网关配置")
      const changed =
        config.protocol !== draft.protocol ||
        config.endpoint !== draft.endpoint ||
        config.model !== draft.model ||
        config.apiKey !== draft.apiKey
      session.setState({
        config: { ...draft, model: draft.model.trim() },
        settings: false,
        ...(changed ? { messages: [] } : {}),
      })
    } catch (e) {
      setError(failure(e))
    }
  }
  return (
    <div className="flex min-h-0 flex-col gap-3 overflow-auto p-3 text-body-sm">
      <h3 className="text-body-md-strong">AI 模型设置</h3>
      <Select
        aria-label="服务类型"
        value={draft.protocol}
        onValueChange={(value) =>
          update({
            protocol: value === "muse" ? "muse" : "compatible",
            model: "",
            endpoint: value === "muse" ? "/v1/ai" : "",
            apiKey: "",
          })
        }
      >
        <Select.Item value="compatible">OpenAI 兼容服务</Select.Item>
        <Select.Item value="muse">MapSeek 网关</Select.Item>
      </Select>
      <label className="grid gap-1">
        服务地址
        <Input
          type="url"
          placeholder={gateway ? "/v1/ai" : "https://example.com/v1"}
          value={draft.endpoint}
          onChange={(e) =>
            update({ endpoint: e.target.value, apiKey: "", ...(gateway ? { model: "" } : {}) })
          }
        />
      </label>
      <label className="grid gap-1">
        API Key（可选）
        <Input
          type="password"
          autoComplete="off"
          value={draft.apiKey}
          onChange={(e) => update({ apiKey: e.target.value })}
        />
      </label>
      {gateway && (
        <Button variant="outline" disabled={loading} onClick={loadProfiles}>
          {loading ? "正在读取…" : "读取模型列表"}
        </Button>
      )}
      {items.length > 0 ? (
        <Select aria-label="选择模型" value={draft.model} onValueChange={(model) => update({ model })}>
          {items.map((p) => (
            <Select.Item key={p.id} value={p.id}>
              {p.name} · {p.model}
            </Select.Item>
          ))}
        </Select>
      ) : (
        <label className="grid gap-1">
          {gateway ? "模型配置 ID" : "模型名称"}
          <Input value={draft.model} onChange={(e) => update({ model: e.target.value })} />
        </label>
      )}
      <p className="text-muted-foreground">
        请选择支持工具调用的可信服务，需要允许浏览器跨域访问。设置和密钥仅保留在当前页面。
        {messages.length > 0 ? "更换配置会清空对话记录。" : ""}
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => session.setState({ settings: false })}>
          取消
        </Button>
        <Button className="flex-1" disabled={loading} onClick={save}>
          使用此模型
        </Button>
      </div>
    </div>
  )
}

type Props = Cartography & { session: CartographySession; onBusyChange: (busy: boolean) => void }
export default function AICartographyPanel(props: Props) {
  const { session, ready, onBusyChange } = props
  const { config, prompt, settings, messages, images, picked } = useStore(session)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  const input = useRef<HTMLInputElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  const controller = useRef<AbortController | null>(null)
  const confirm = useConfirm()
  const configured = !!config.model
  useLayoutEffect(() => {
    latest.current = props
  })
  useLayoutEffect(
    () => () => {
      controller.current?.abort()
      controller.current = null
    },
    [],
  )
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight
  }, [messages, settings])
  function append(message: AIMessage) {
    session.setState((s) => ({ messages: [...s.messages, message].slice(-40) }))
  }
  async function run(task: (request: AbortController) => Promise<void>) {
    if (controller.current) return
    const request = (controller.current = new AbortController())
    setBusy(true)
    onBusyChange(true)
    setError("")
    try {
      await task(request)
    } catch (e) {
      if (!request.signal.aborted) setError(failure(e))
    } finally {
      if (controller.current === request) {
        controller.current = null
        setBusy(false)
        onBusyChange(false)
        if (request.signal.aborted) setStatus("已停止，已应用的修改保留在草稿中。")
      }
    }
  }
  function attach(file?: File) {
    void run(async (request) => {
      setStatus(file ? "正在读取图片…" : "正在截取地图…")
      const revision = props.getSnapshot().revision
      let image: MapImage
      if (file) image = await readMapImage(file)
      else if (props.map) image = await captureMap(props.map, revision, request.signal)
      else throw new Error("地图尚未就绪")
      request.signal.throwIfAborted()
      if (props.getSnapshot().revision !== revision) throw new Error("地图已变化，请重新添加")
      session.setState({ images: [...images, image] })
      setStatus("")
    })
  }
  function send() {
    if (!configured) {
      session.setState({ settings: true })
      return
    }
    if (!ready || (!prompt.trim() && !images.length)) return
    void run(async (request) => {
      if (picked && picked.revision !== props.getSnapshot().revision)
        throw new Error("地图已变化，请清空对话后重新点选。")
      const content = prompt.trim() || "请分析附件并提出地图调整建议"
      const message: AIMessage = { role: "user", content, images }
      setStatus("正在分析地图…")
      append({ role: "user", content })
      session.setState({ prompt: "", images: [] })
      let failed = false
      const tools = cartographyTools(
        () => latest.current,
        picked,
        request,
        async (title, detail) =>
          confirm({
            title,
            description: (
              <code className="block max-h-60 overflow-auto whitespace-pre-wrap break-all text-body-sm">
                {detail}
              </code>
            ),
            confirmText: "允许",
            cancelText: "停止",
          }),
      )
      try {
        await runCartography({
          config,
          context: JSON.stringify({ mapsetUid: null }),
          signal: request.signal,
          messages: [...messages.filter((m) => m.role !== "tool").slice(-8), message],
          assertCurrent: tools.assertCurrent,
          execute: (name, args) => {
            setStatus((toolLabels[name] ?? "处理地图") + "…")
            return tools.execute(name, args)
          },
          onToolResult: (name, bad) => {
            failed ||= bad
            append({
              role: "tool",
              content: (toolLabels[name] ?? "地图操作") + (bad ? " · 失败" : " · 完成"),
            })
          },
          onMessage: (text) => append({ role: "assistant", content: text }),
        })
        setStatus(failed ? "部分操作失败，请检查地图和操作记录。" : "")
        session.setState({ picked: undefined })
      } catch (e) {
        if (!request.signal.aborted && controller.current === request) {
          session.setState((s) => ({
            prompt,
            images,
            ...(s.messages.at(-1)?.role === "user" ? { messages } : {}),
          }))
          setStatus("")
        }
        throw e
      }
    })
  }
  if (settings) return <ModelSettings session={session} />
  const canAttach = !busy && images.length < MAX_IMAGES
  return (
    <div className="flex min-h-0 flex-1 flex-col text-body-sm">
      <div className="flex items-center gap-1 border-b border-border p-2">
        <Button
          variant="ghost"
          size="sm"
          className="min-w-0 flex-1 justify-start"
          disabled={busy}
          onClick={() => session.setState({ settings: true })}
        >
          <IconSettings />
          <span className="truncate">{config.model || "配置 AI 模型"}</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => {
            session.setState(emptyConversation)
            setError("")
            setStatus("")
          }}
        >
          新对话
        </Button>
      </div>
      <div ref={thread} role="log" className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3">
        {!messages.length && (
          <div className="grid gap-2">
            <h3 className="flex items-center gap-2 text-body-md-strong">
              <IconSparkles className="size-4 text-primary" />
              想怎样调整地图？
            </h3>
            <p className="text-muted-foreground">描述你想要的效果，或从地图批注和点选工具带入目标。</p>
            {[
              "改成深色底图，突出道路和水系",
              "统一图层配色，增强前景与背景的层次",
              "检查标注可读性，先给出建议",
            ].map((t) => (
              <Button
                key={t}
                size="sm"
                variant="outline"
                className="h-auto justify-start whitespace-normal text-start"
                onClick={() => session.setState({ prompt: [prompt, t].filter(Boolean).join("\n") })}
              >
                {t}
              </Button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={
              m.role === "user"
                ? "bg-selection-bg p-2 whitespace-pre-wrap wrap-anywhere"
                : m.role === "tool"
                  ? "text-muted-foreground"
                  : "whitespace-pre-wrap wrap-anywhere"
            }
          >
            {m.content}
          </div>
        ))}
      </div>
      <div className="grid gap-2 border-t border-border p-3">
        {error ? (
          <p role="alert" className="max-h-24 overflow-auto break-all text-destructive">
            {error}
          </p>
        ) : (
          status && <output>{status}</output>
        )}
        {picked && <span className="truncate text-primary">点选范围 · {picked.target.layerId}</span>}
        {images.length > 0 && (
          <div className="flex gap-2">
            {images.map((img, i) => (
              <Button
                key={i}
                size="sm"
                variant="outline"
                aria-label={"移除图片 " + (i + 1)}
                disabled={busy}
                onClick={() => session.setState({ images: images.filter((_, j) => j !== i) })}
              >
                <img src={img.data} alt={img.label} className="size-6 object-cover" />
                <IconX />
              </Button>
            ))}
          </div>
        )}
        <Textarea
          aria-label="配图要求"
          placeholder="描述配图要求，Enter 发送"
          className="max-h-40"
          value={prompt}
          disabled={busy}
          onChange={(e) => session.setState({ prompt: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
        />
        <p className="text-muted-foreground">发送后模型可读取地图视图和图层样式，修改草稿前会请你确认。</p>
        <div className="flex items-center gap-1">
          <input
            hidden
            type="file"
            accept="image/png,image/jpeg,image/webp"
            ref={input}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) attach(file)
              e.target.value = ""
            }}
          />
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="添加图片"
            title="添加图片"
            disabled={!canAttach}
            onClick={() => input.current?.click()}
          >
            <IconPaperclip />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="截取地图"
            title="截取地图"
            disabled={!props.map || !ready || !canAttach}
            onClick={() => attach()}
          >
            <IconCamera />
          </Button>
          {busy ? (
            <Button
              size="sm"
              variant="outline"
              className="ms-auto"
              onClick={() => controller.current?.abort()}
            >
              停止
            </Button>
          ) : (
            <Button
              size="sm"
              className="ms-auto"
              disabled={configured && (!ready || (!prompt.trim() && !images.length))}
              onClick={send}
            >
              <IconSend />
              {configured ? "发送" : "设置模型"}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
