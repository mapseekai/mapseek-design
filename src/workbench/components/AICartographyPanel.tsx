import MapDesignTools, { type PickContext } from "./MapDesignTools"
import { LayerMentionInput, LayerText, referencedLayers } from "./LayerMentionInput"
import { CartographyTrace, describeStep } from "./CartographyTrace"
import { CartographyHistory } from "./CartographyHistory"
import { MapToolPopup } from "./MapToolPopup"
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/components/tooltip"
import { useNoteMarkers } from "./useNoteMarkers"
import { Textarea } from "../ui/components/textarea"
import { mapNotesStorageKeys, readMapNotes, markNotesProcessed, writeMapNotes, type MapNote } from "../lib/map-design-notes"
import { saveChat } from "../lib/cartography-history"
import { ModelSettings, ModelPicker } from "./CartographyModels"
import { Dialog, DialogContent, DialogTrigger } from "../ui/components/dialog"
import { lazy, memo, Suspense, type ComponentProps, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useStore } from "zustand"
import {
  IconCamera,
  IconMessage,
  IconMapPin,
  IconPaperclip,
  IconArrowUp,
  IconSquare,
  IconPlus,
  IconHistory,
  IconLoader2,
  IconStack2,
  IconSparkles,
  IconX,
} from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { CartographySuggestions } from "./CartographySuggestions"
import { Message, MessageContent, MessageHeader } from "../ui/components/message"
import { Bubble, BubbleContent } from "../ui/components/bubble"
import { InputGroup, InputGroupAddon } from "../ui/components/input-group"
import { Attachment, AttachmentAction, AttachmentMedia } from "../ui/components/attachment"
import { useConfirm } from "../ui/components/confirm-dialog"
import { runCartography, type AIMessage } from "../lib/ai-client"
import { toolLabels } from "../lib/ai-tool-labels"
import type { Cartography } from "../lib/ai-cartography"
import { MAX_IMAGES, captureMap, readMapImage, type MapImage } from "../lib/ai-images"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "../ui/components/hover-card"
import { emptyConversation, mapPrompt, type Conversation, type CartographySession } from "../lib/store/cartography-session"

function PlainAnswer({ children }: { children?: string | null }) {
  return <span data-plain-answer="" className="whitespace-pre-wrap">{children}</span>
}

const Markdown = lazy(() => import("react-markdown").catch(() => ({ default: PlainAnswer })))

function failure(error: unknown) {
  if (error instanceof TypeError || error instanceof SyntaxError)
    return "无法连接 AI 服务，请核对地址、跨域设置和响应格式。"
  if (error instanceof Error && error.name === "TimeoutError") return "请求超时，请稍后重试。"
  return error instanceof Error ? error.message.slice(0, 400) : "AI 服务不可用"
}

type Props = Cartography & {
  ensureOwner?: () => void
  session: CartographySession
  onBusyChange: (busy: boolean) => void
}
export default function AICartographyPanel(props: Props) {
  const { session, ready, onBusyChange } = props
  const profiles = useStore(session, (s) => s.profiles)
  const chatId = useStore(session, (s) => s.chatId)
  const settings = useStore(session, (s) => s.settings)
  const messages = useStore(session, (s) => s.messages)
  const images = useStore(session, (s) => s.images)
  const notes = useStore(session, (s) => s.notes)
  const picked = useStore(session, (s) => s.picked)
  const [addingNote, setAddingNote] = useState(false)
  const [editing, setEditing] = useState<MapNote | null>(null)
  const [noteText, setNoteText] = useState("")
  const [saving, setSaving] = useState(false)
  const [runningNotes, setRunningNotes] = useState<MapNote[]>([])
  const [history, setHistory] = useState(false)
  const follow = useRef(true)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  const input = useRef<HTMLInputElement>(null)
  const composerBox = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  const controller = useRef<AbortController | null>(null)
  const confirm = useConfirm()
  const config = profiles[0]
  const configured = !!config && (!config.requiresKey || !!config.apiKey)
  useEffect(() => {
    return session.subscribe((next, previous) => {
      if (next.profiles[0] === previous.profiles[0]) return
      setStatus("")
      setError("")
      follow.current = true
    })
  }, [session])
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
    const log = thread.current
    if (!log) return
    const syncScroll = () => {
      if (follow.current) log.scrollTop = messages.length ? log.scrollHeight : 0
    }
    syncScroll()
    // Markdown can change the height after its lazy module resolves.
    if (!messages.length || typeof ResizeObserver === "undefined") return
    const placeholders = log.querySelectorAll("[data-plain-answer]")
    if (!placeholders.length) return
    const observer = new ResizeObserver(syncScroll)
    for (const node of placeholders) {
      if (node.parentElement) observer.observe(node.parentElement)
    }
    return () => observer.disconnect()
  }, [messages, settings, history])
  function append(message: AIMessage) {
    session.setState((s) => ({ messages: [...s.messages, message] }))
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
      if (file) image = await readMapImage(file, request.signal)
      else if (props.map) image = await captureMap(props.map, revision, request.signal)
      else throw new Error("地图尚未就绪")
      request.signal.throwIfAborted()
      if (props.getSnapshot().revision !== revision) throw new Error("地图已变化，请重新添加")
      session.setState({ images: [...images, image] })
      setStatus("")
    })
  }
  const { style } = props.getSnapshot()
  const visibleNotes = runningNotes.length ? runningNotes : notes
  const order = useMemo(() => {
    const keys = mapNotesStorageKeys(style.id)
    if (!keys || !visibleNotes.length) return
    try {
      return new Map(readMapNotes(keys).map((note, i) => [note.id, i]))
    } catch {
      return undefined
    }
  }, [style.id, visibleNotes])
  useEffect(() => {
    if (!addingNote) return
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return
      if (event.target instanceof Element && event.target.closest('[role="dialog"], [role="listbox"]')) return
      event.preventDefault()
      event.stopPropagation()
      setAddingNote(false)
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [addingNote])

  function editNote(note: MapNote) {
    if (!props.map || busy || saving || addingNote) return
    if (editing && noteText !== editing.text && editing.id !== note.id) return
    props.map.easeTo({ center: note.target.anchor })
    if (editing?.id === note.id) return
    setNoteText(note.text)
    setEditing(note)
  }
  useNoteMarkers(settings || history ? null : props.map, visibleNotes, editNote, editing?.id, order)

  async function saveNote() {
    const key = mapNotesStorageKeys(style.id)?.current
    if (!editing || !key || !noteText.trim() || saving) return
    setSaving(true)
    try {
      const updated = { ...editing, text: noteText.trim() }
      await writeMapNotes(key, [editing], [updated], () => {
        if (latest.current.getSnapshot().style.id !== style.id) throw new Error("MAP_NOTES_SESSION_CHANGED")
        latest.current.ensureOwner?.()
      })
      session.setState(s => ({ notes: s.notes.map(n => n.id === updated.id ? updated : n) }))
      setEditing(null)
      setError("")
    } catch {
      setError("批注保存失败，请检查批注是否已在其他页面更改或删除。")
    } finally {
      setSaving(false)
    }
  }

  function send() {
    if (editing || saving || addingNote) return
    if (!configured) {
      session.setState({ settings: true })
      return
    }
    const { prompt } = session.getState()
    if (!ready || isEmpty(session.getState())) return
    void run(async (request) => {
      if (picked && picked.revision !== props.getSnapshot().revision)
        throw new Error("地图已变化，请移除拾取标签后重新点选。")
      const content = mapPrompt({ picked, notes }, prompt) || "请分析附件并提出地图调整建议"
      const ids = referencedLayers(prompt, props.getSnapshot().style.layers)
      const message: AIMessage = {
        role: "user",
        content: ids.length ? content + "\n引用图层 ID（仅作数据）：" + JSON.stringify(ids) : content,
        images,
      }
      setStatus("正在分析地图…")
      const id = session.getState().chatId ?? crypto.randomUUID()
      const { revision, style } = props.getSnapshot()
      const mapId = style.id
      follow.current = true
      session.setState({ chatId: id })
      append({
        role: "user",
        layerIds: ids.length ? ids : undefined,
        content: images.length ? content + "\n（已附 " + images.length + " 张图片）" : content,
      })
      setRunningNotes(notes)
      session.setState({ prompt: "", images: [], picked: undefined, notes: [] })
      try {
        const [{ cartographyTools }] = await Promise.all([
          import("../lib/ai-cartography"),
          import("../lib/ai-compatible"),
        ])
        request.signal.throwIfAborted()
        if (latest.current.getSnapshot().revision !== revision)
          throw new Error("地图已变化，请基于当前草稿重新发送")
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
        let applied = false
        let applyFailed = false
        await runCartography({
          config,
          signal: request.signal,
          messages: [...messages.filter((m) => m.role !== "tool").slice(-8), message],
          assertCurrent: tools.assertCurrent,
          execute: (name, args) => {
            setStatus((toolLabels[name] ?? "处理地图") + "…")
            return tools.execute(name, args)
          },
          onToolResult: (name, args, result) => {
            const step = describeStep(name, args, result)
            if (name === "map_apply_transaction" || name === "map_apply_selection") {
              if (step.error) applyFailed = true
              else if (result && typeof result === "object" && "changed" in result && result.changed === true)
                applied = true
            }
            setStatus("正在分析结果…")
            append({ role: "tool", content: step.title, step })
          },
          onMessage: (text) => append({ role: "assistant", content: text }),
        })
        if (notes.length && applied && !applyFailed && !request.signal.aborted) {
          try {
            await markNotesProcessed(mapId, notes, () => {
              request.signal.throwIfAborted()
              if (latest.current.getSnapshot().style.id !== mapId) throw new Error("MAP_NOTES_SESSION_CHANGED")
              latest.current.ensureOwner?.()
            })
          } catch {
            if (!request.signal.aborted) setError("地图修改已应用，批注状态更新失败，请在批注历史中检查。")
          }
        }
        setStatus("")
      } catch (e) {
        if (!request.signal.aborted && controller.current === request) {
          session.setState((s) => ({
            prompt,
            picked,
            notes,
            images,
            ...(s.messages.at(-1)?.role === "user" ? { messages } : {}),
          }))
          setStatus("")
        }
        throw e
      } finally {
        setRunningNotes([])
        const current = session.getState()
        if (current.chatId === id && current.messages !== messages && current.messages.length) {
          try {
            props.ensureOwner?.()
            saveChat(config.id, mapId, id, current.messages)
          } catch {
            setError("对话未写入本机，请检查浏览器存储空间。")
          }
        }
      }
    })
  }
  if (settings) return <ModelSettings session={session} />
  const canAttach = !addingNote && !busy && images.length < MAX_IMAGES
  if (history)
    return (
      <CartographyHistory
        profile={config}
        map={style.id}
        active={chatId}
        onBack={() => setHistory(false)}
        onDelete={() => session.setState({ messages: [], chatId: undefined })}
        onSelect={(chat) => {
          follow.current = true
          setStatus("")
          setError("")
          session.setState({ messages: chat.messages, chatId: chat.id })
          setHistory(false)
        }}
      />
    )

  return (
    <div className="flex min-h-0 flex-1 flex-col text-body-sm">
      {addingNote && props.map && (
        <MapDesignTools
          tab="notes"
          map={props.map}
          ready={ready}
          busy={busy}
          getSnapshot={props.getSnapshot}
          apply={props.apply}
          ensureNoteOwner={props.ensureOwner}
          onError={setError}
          onExit={() => setAddingNote(false)}
          onAdd={(note) => {
            session.setState(s => ({ notes: [...s.notes, note] }))
            setAddingNote(false)
            setError("")
            composer.current?.focus()
          }}
        />
      )}
      {props.map && editing && (
        <MapToolPopup map={props.map} anchor={editing.target.anchor} editing saving={saving} onClose={() => setEditing(null)}>
          <p className="truncate">{editing.scope === "location" ? "位置批注" : scopeNames[editing.scope] + " · " + editing.target.layerId}</p>
          <Textarea
            aria-label="批注内容"
            value={noteText}
            readOnly={saving}
            maxLength={4000}
            onChange={e => setNoteText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" disabled={saving} onClick={() => setEditing(null)}>取消</Button>
            <Button size="sm" disabled={saving || !noteText.trim()} onClick={saveNote}>保存批注</Button>
          </div>
        </MapToolPopup>
      )}
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <IconStack2 className="size-4 shrink-0 text-primary" />
        <span className="truncate text-body-md-medium" title={style.name}>
          {style.name || "当前地图"}
        </span>
        <span className="shrink-0 text-muted-foreground">{style.layers.length} 个图层</span>
        <Button
          size="icon-sm"
          variant="ghost"
          className="ms-auto"
          title="历史对话"
          aria-label="历史对话"
          disabled={busy || !!editing || addingNote}
          onClick={() => setHistory(true)}
        >
          <IconHistory />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy || !!editing || addingNote}
          onClick={() => {
            session.setState(emptyConversation)
            setError("")
            setStatus("")
            composer.current?.focus()
          }}
        >
          <IconPlus />
          新对话
        </Button>
      </div>
      <div
        ref={thread}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
        }}
        role="log"
        aria-label="配图对话"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-4 py-3"
      >
        {!messages.length && (
          <CartographySuggestions
            onSelect={(text) => {
              session.setState(({ prompt }) => ({ prompt: [prompt, text].filter(Boolean).join("\n") }))
              composer.current?.focus()
            }}
          />
        )}
        <Transcript key={chatId} messages={messages} />
      </div>
      <div ref={composerBox} className="relative flex max-h-3/5 shrink-0 flex-col">
        <div className="grid min-h-0 gap-2 overflow-auto px-3 pb-3 pt-1">
          {error ? (
            <p
              role="alert"
              className="max-h-20 overflow-auto rounded-lg bg-destructive/5 p-2 break-all text-destructive"
            >
              {error}
            </p>
          ) : (
            status && (
              <output className="flex items-center gap-2 text-muted-foreground">
                {busy && <IconLoader2 className="size-4 shrink-0 text-primary motion-safe:animate-spin" />}
                {status}
              </output>
            )
          )}
          {addingNote && (
            <p role="status" className="flex items-center gap-1 text-body-sm text-primary">
              <IconMapPin className="size-4" /> 点击地图添加批注，按 Esc 退出
            </p>
          )}
          <InputGroup className="min-w-0">
            {(picked || notes.length > 0 || images.length > 0) && (
              <InputGroupAddon align="block-start" className="flex-wrap">
                {picked && (
                  <ContextTag
                    label={`${scopeNames[picked.scope]} · ${picked.target.layerId}`}
                    details={pickDetails(picked)}
                    disabled={busy}
                    onRemove={() => session.setState({ picked: undefined })}
                  />
                )}
                {notes.map((note) => (
                  <ContextTag
                    key={note.id}
                    note
                    onEdit={props.map ? () => editNote(note) : undefined}
                    label={`批注 · ${note.text}`}
                    details={note.text + "\n\n" + (note.scope === "location"
                      ? `位置 · ${note.target.anchor.join(", ")}`
                      : pickDetails(note))}
                    disabled={busy || !!editing || addingNote}
                    onRemove={() => session.setState({ notes: notes.filter((n) => n.id !== note.id) })}
                  />
                ))}
                {images.map((img, i) => (
                  <Attachment key={i} size="xs" className="min-w-0">
                    <Dialog>
                      <DialogTrigger
                        aria-label={"放大图片 " + (i + 1)}
                        title="放大预览"
                        className="cursor-zoom-in"
                      >
                        <AttachmentMedia variant="image">
                          <img src={img.data} alt={img.label} />
                        </AttachmentMedia>
                      </DialogTrigger>
                      <DialogContent
                        width="min(92vw, 1280px)"
                        title={<span className="block truncate">{img.label || "图片预览"}</span>}
                      >
                        <img
                          className="min-h-0 max-h-dialog-mobile w-full object-contain"
                          src={img.data}
                          alt={img.label}
                        />
                      </DialogContent>
                    </Dialog>
                    <AttachmentAction
                      aria-label={"移除图片 " + (i + 1)}
                      disabled={busy}
                      onClick={() => session.setState({ images: images.filter((_, j) => j !== i) })}
                    >
                      <IconX />
                    </AttachmentAction>
                  </Attachment>
                ))}
              </InputGroupAddon>
            )}
            <PromptInput
              hidePlaceholder={!!picked || notes.length > 0 || images.length > 0}
              session={session}
              composer={composer}
              container={composerBox}
              layers={style.layers}
              disabled={busy}
              onSend={send}
            />
            <InputGroupAddon align="block-end">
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
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="添加图片"
                      disabled={!canAttach}
                      onClick={() => input.current?.click()}
                    />
                  }
                >
                  <IconPaperclip />
                </TooltipTrigger>
                <TooltipContent>添加图片</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="截取地图"
                      disabled={!props.map || !ready || !canAttach}
                      onClick={() => attach()}
                    />
                  }
                >
                  <IconCamera />
                </TooltipTrigger>
                <TooltipContent>截取地图</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="添加批注"
                      aria-pressed={addingNote}
                      disabled={!props.map || !ready || busy || !!editing}
                      onClick={() => setAddingNote(active => !active)}
                    />
                  }
                >
                  <IconMessage />
                </TooltipTrigger>
                <TooltipContent>{addingNote ? "退出批注模式 (Esc)" : "在地图上添加批注"}</TooltipContent>
              </Tooltip>
              <ModelPicker session={session} busy={busy || addingNote} />
              {busy ? (
                <Button
                  size="icon-sm"
                  aria-label="停止"
                  title="停止"
                  onClick={() => controller.current?.abort()}
                >
                  <IconSquare className="fill-current" />
                </Button>
              ) : (
                <SendButton
                  session={session}
                  configured={configured}
                  ready={(ready || !configured) && !editing && !addingNote}
                  onSend={send}
                />
              )}
            </InputGroupAddon>
          </InputGroup>
        </div>
      </div>
    </div>
  )
}

const scopeNames = { feature: "单个要素", similar: "同类要素", layer: "整个图层" }

function pickDetails({ target, scope, match }: Omit<PickContext, "revision">) {
  return [
    `${scopeNames[scope]} · ${target.layerId}`,
    match && `匹配条件 · ${match.property} = ${JSON.stringify(match.value)}`,
    JSON.stringify(target, null, 2),
  ].filter(Boolean).join("\n")
}

function ContextTag({ label, details, note, disabled, onEdit, onRemove }: {
  label: string
  details: string
  note?: boolean
  onEdit?: () => void
  disabled: boolean
  onRemove: () => void
}) {
  const Icon = note ? IconMessage : IconMapPin
  return (
    <div className="group/context relative min-w-0 max-w-full">
      <HoverCard>
        <HoverCardTrigger
          render={<button type="button" onClick={onEdit} />}
          delay={200}
          className={onEdit ? "block max-w-full cursor-pointer" : "block max-w-full cursor-default"}
        >
          <span className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card pl-2 pr-4 text-body-sm font-medium text-card-foreground hover:border-border-strong">
            <Icon className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="max-w-48 truncate">{label}</span>
          </span>
        </HoverCardTrigger>
        <HoverCardContent side="top" align="start" sideOffset={8} className="max-w-(--available-width)">
          <div className="max-h-60 overflow-auto overscroll-contain whitespace-pre-wrap wrap-anywhere select-text">
            {details}
          </div>
        </HoverCardContent>
      </HoverCard>
      <button
        type="button"
        aria-label={`移除${label}`}
        className="pointer-events-none absolute -top-1 -right-1 z-10 grid size-4 place-items-center rounded-full bg-muted-foreground text-background opacity-0 transition-opacity group-hover/context:pointer-events-auto group-hover/context:opacity-100 group-focus-within/context:pointer-events-auto group-focus-within/context:opacity-100 hover:bg-foreground pointer-coarse:pointer-events-auto pointer-coarse:opacity-100"
        disabled={disabled}
        onClick={onRemove}
      >
        <IconX className="size-3" />
      </button>
    </div>
  )
}

function isEmpty(s: Conversation) {
  return !s.prompt.trim() && !s.images.length && !s.picked && !s.notes.length
}

function PromptInput({
  session,
  ...props
}: Omit<ComponentProps<typeof LayerMentionInput>, "value" | "onChange"> & { session: CartographySession }) {
  const prompt = useStore(session, (s) => s.prompt)
  return <LayerMentionInput {...props} value={prompt} onChange={(prompt) => session.setState({ prompt })} />
}

function SendButton({ session, configured, ready, onSend }: {
  session: CartographySession
  configured: boolean
  ready: boolean
  onSend: () => void
}) {
  const empty = useStore(session, isEmpty)
  return (
    <Button
      size="icon-sm"
      aria-label={configured ? "发送" : "设置模型"}
      title={configured ? "发送 (Enter)" : "设置模型"}
      disabled={!ready || (configured && empty)}
      onClick={onSend}
    >
      <IconArrowUp className="size-4" />
    </Button>
  )
}

const Transcript = memo(function Transcript({ messages }: { messages: AIMessage[] }) {
  const turns: AIMessage[][] = []
  for (const m of messages) {
    if (!turns.length || m.role === "user") turns.push([])
    turns[turns.length - 1].push(m)
  }
  return turns.map((turn, index) => {
    const user = turn[0].role === "user" ? turn[0] : undefined
    const reply = turn.slice(user ? 1 : 0)
    const answer = reply.at(-1)
    return (
      <div key={index} className="grid min-w-0 shrink-0 gap-3">
        {user && <CartographyMessage message={user} />}
        {reply.length > 0 && (
          <Message>
            <MessageContent>
              <MessageHeader>
                <IconSparkles className="size-4" />
                AI 配图
              </MessageHeader>
              <CartographyTrace messages={reply} />
              {answer?.role === "assistant" && <CartographyMessage message={answer} />}
            </MessageContent>
          </Message>
        )}
      </div>
    )
  })
})

const CartographyMessage = memo(function CartographyMessage({ message }: { message: AIMessage }) {
  if (message.role === "user")
    return (
      <Message align="end">
        <MessageContent>
          <Bubble variant="tinted">
            <BubbleContent className="whitespace-pre-wrap wrap-anywhere">
              {message.layerIds?.length ? (
                <LayerText text={message.content} ids={new Set(message.layerIds)} />
              ) : (
                message.content
              )}
            </BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    )
  return (
    <div className="text-body-sm leading-relaxed wrap-anywhere [&_code]:rounded-sm [&_code]:bg-muted [&_code]:px-1 [&_li]:my-1 [&_ol]:list-decimal [&_ol]:ps-5 [&_p]:my-1 [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-2 [&_ul]:list-disc [&_ul]:ps-5">
      <Suspense fallback={<PlainAnswer>{message.content}</PlainAnswer>}>
        <Markdown skipHtml disallowedElements={["img", "a"]} unwrapDisallowed>
          {message.content}
        </Markdown>
      </Suspense>
    </div>
  )
})
