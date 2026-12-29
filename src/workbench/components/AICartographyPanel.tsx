import { useEditorUiApi } from "../lib/store/editor-ui-store"
import { trackRun } from "../lib/ai-run"
import { direct, PlanDecision, ReviewCards, RunPicker } from "./CartographyRun"
import { ContextMeter } from "./ContextMeter"
import { ApprovalPicker } from "./ApprovalPicker"
import MapDesignTools, { type PickContext } from "./MapDesignTools"
import { LayerMentionInput, layerMessageText, referencedLayers } from "./LayerMentionInput"
import { CartographyTrace, describeStep } from "./CartographyTrace"
import CartographyReferences from "./CartographyReferences"
import { CartographyHistory, StoredCartographyHistory } from "./CartographyHistory"
import { MapToolPopup } from "./MapToolPopup"
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/components/tooltip"
import { useNoteMarkers } from "./useNoteMarkers"
import { Textarea } from "../ui/components/textarea"
import { resolveSubmittedNotes, useAnnotationDraft } from "../lib/workbench-annotations"
import { useWorkbenchStorage } from "../lib/workbench-storage"
import { isTextNote, noteLabel, mapNotesStorageKeys, readMapNotes, markNotesProcessed, writeMapNotes, type MapNote, type WorkbenchNotes } from "../lib/map-design-notes"
import { ModelSettings, ModelPicker, useHostModels } from "./CartographyModels"
import { Dialog, DialogContent, DialogTrigger } from "../ui/components/dialog"
import { Fragment, memo, type ComponentProps, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useStore } from "zustand"
import {
  IconCamera,
  IconMessage,
  IconMapPin,
  IconPaperclip,
  IconPlus,
  IconHistory,
  IconLoader2,
  IconStack2,
  IconX,
} from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { CartographySuggestions } from "./CartographySuggestions"
import { Bubble, BubbleContent } from "../ui/components/bubble"
import { MessageHeader } from "../ui/components/message"
import { useMessageScroller } from "../ui/components/message-scroller"
import { Tag } from "../ui/components/tag"
import {
  Chat, ChatContent, ChatMessage, ChatMessageItem, ChatScrollButton, ChatThread, ChatViewport,
} from "../ui/ai-elements/chat"
import { LazyMessageResponse } from "../ui/ai-elements/lazy-markdown"
import { Checkpoint } from "../ui/ai-elements/checkpoint"
import { InputGroup } from "../ui/components/input-group"
import {
  PromptInputButton, PromptInputHeader, PromptInputFooter, PromptInputTools, PromptInputSubmit,
} from "../ui/ai-elements/prompt-input"
import { Attachment, AttachmentRemove, AttachmentPreview } from "../ui/ai-elements/attachments"
import { useConfirm } from "../ui/components/confirm-dialog"
import { runCartography, type AIMessage } from "../lib/ai-client"
import { toolLabels } from "../lib/ai-tool-labels"
import type { Cartography } from "../lib/ai-cartography"
import { MAX_IMAGES, captureMap, readMapImage, type MapImage } from "../lib/ai-images"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "../ui/components/hover-card"
import { emptyConversation, mapPrompt, type Conversation, type CartographySession } from "../lib/store/cartography-session"

function transcript(messages: AIMessage[]) {
  return messages.map(({ references: _references, images: _images, ...message }) => message)
}

function failure(error: unknown) {
  if (error instanceof TypeError || error instanceof SyntaxError)
    return "无法连接 AI 服务，请核对地址、跨域设置和响应格式。"
  if (error instanceof Error && error.name === "TimeoutError") return "请求超时，请稍后重试。"
  return error instanceof Error ? error.message.slice(0, 400) : "AI 服务不可用"
}

type Props = Cartography & {
  noteHost?: WorkbenchNotes
  ensureOwner?: () => void
  session: CartographySession
  onBusyChange: (busy: boolean) => void
}
export default function AICartographyPanel(props: Props) {
  const uiStore = useEditorUiApi()
  const { session, ready, onBusyChange } = props
  const models = useHostModels(session)
  const { service, history: storage, chats } = session
  const profiles = useStore(session, (s) => s.profiles)
  const chatId = useStore(session, (s) => s.chatId)
  const settings = useStore(session, (s) => s.settings)
  const messages = useStore(session, (s) => s.messages)
  const images = useStore(session, (s) => s.images)
  const references = useStore(session, (s) => s.references)
  const [readingReferences, setReadingReferences] = useState(false)
  const notes = useStore(session, (s) => s.notes)
  const picked = useStore(session, (s) => s.picked)
  const [addingNote, setAddingNote] = useState(false)
  const [editing, setEditing] = useState<MapNote | null>(null)
  const [noteText, setNoteText] = useState("")
  const [saving, setSaving] = useState(false)
  const [runningNotes, setRunningNotes] = useState<MapNote[]>([])
  const [history, setHistory] = useState(false)
  const [runSettings, setRunSettings] = useState(direct)
  const [decide, setDecide] = useState<((accepted: boolean) => void) | null>(null)
  const [liveUsage, setLiveUsage] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  const input = useRef<HTMLInputElement>(null)
  const composerBox = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLElement>(null)
  const latest = useRef(props)
  const controller = useRef<AbortController | null>(null)
  const confirm = useConfirm()
  const config = profiles[0]
  const configured = !!config && (!config.requiresKey || !!config.apiKey)
  useEffect(() => {
    return session.subscribe((next, previous) => {
      if (next.profiles[0] === previous.profiles[0]) return
      if (session.chats && previous.profiles[0] && (next.profiles[0]?.id !== previous.profiles[0].id ||
        next.profiles[0]?.model !== previous.profiles[0].model)) controller.current?.abort()
      setStatus("")
      setError("")
    })
  }, [session])
  useLayoutEffect(() => {
    latest.current = props
  })
  useLayoutEffect(() => {
    const cancel = () => {
      controller.current?.abort()
      controller.current = null
    }
    session.lifetime.signal.addEventListener("abort", cancel)
    return () => {
      session.lifetime.signal.removeEventListener("abort", cancel)
      cancel()
    }
  }, [session])
  function assertSession() {
    if (!session.isCurrent()) throw new Error("会话已切换，请重新选择模型。")
  }
  function append(message: AIMessage) {
    session.setState((s) => ({ messages: [...s.messages, message] }))
  }
  async function run(task: (request: AbortController) => Promise<void>) {
    if (controller.current || session.lifetime.signal.aborted) return
    const request = (controller.current = new AbortController())
    setBusy(true)
    onBusyChange(true)
    setError("")
    try {
      assertSession()
      await task(request)
    } catch (e) {
      if (!request.signal.aborted) {
        setStatus("")
        setError(failure(e))
      }
    } finally {
      if (controller.current === request) {
        controller.current = null
        setLiveUsage(undefined)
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
      assertSession()
      session.setState({ images: [...images, image] })
      setStatus("")
    })
  }
  const { style } = props.getSnapshot()
  const title = typeof style.name === "string" && style.name ? style.name : "当前地图"
  const visibleNotes = runningNotes.length ? runningNotes : notes
  const noteStorage = useWorkbenchStorage()
  const draft = useAnnotationDraft(setError)
  const key = noteStorage?.notes ? undefined : mapNotesStorageKeys(style.id, props.noteHost)?.current
  const order = useMemo(() => {
    if (!key || !visibleNotes.length) return
    try {
      return new Map(readMapNotes({ current: key }, props.noteHost).map((note, i) => [note.id, i]))
    } catch {
      return undefined
    }
  }, [key, props.noteHost, visibleNotes])
  useEffect(() => {
    if (!addingNote) return
    const root = composerBox.current?.closest<HTMLElement>("[data-workbench-root]")
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat || event.defaultPrevented || event.isComposing) return
      if (root && (!(event.target instanceof Element) || event.target.closest("[data-workbench-root]") !== root)) return
      if (event.target instanceof Element && event.target.closest('[role="dialog"], [role="listbox"]')) return
      event.preventDefault()
      event.stopPropagation()
      setAddingNote(false)
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [addingNote])

  function editNote(note: MapNote) {
    if ((!props.map && !isTextNote(note)) || busy || saving || addingNote) return
    if (editing && noteText !== editing.text && editing.id !== note.id) return
    if (!isTextNote(note)) props.map?.easeTo({ center: note.target.anchor })
    if (editing?.id === note.id) return
    draft.begin(note)
    setNoteText(note.text)
    setEditing(note)
  }
  useNoteMarkers(settings || history ? null : props.map, visibleNotes, editNote, editing?.id, order)

  function isCurrentNoteScope() {
    return session.isCurrent() && latest.current.getSnapshot().style.id === style.id &&
      (noteStorage?.notes ? noteStorage.isCurrent() : mapNotesStorageKeys(style.id, latest.current.noteHost)?.current === key)
  }

  async function saveNote() {
    if (!editing || (!key && !noteStorage?.notes) || !noteText.trim() || saving || !isCurrentNoteScope()) return
    setSaving(true)
    try {
      let updated = { ...editing, text: noteText.trim() }
      if (noteStorage?.notes) {
        if (!editing.version) throw new Error("MAP_NOTES_SESSION_CHANGED")
        updated = await draft.save(updated)
        if (!isCurrentNoteScope()) return
        noteStorage.refresh()
      } else if (key) await writeMapNotes(key, [editing], [updated], () => {
        if (!isCurrentNoteScope()) throw new Error("MAP_NOTES_SESSION_CHANGED")
        latest.current.ensureOwner?.()
      }, props.noteHost)
      if (!isCurrentNoteScope()) return
      session.setState(s => ({ notes: s.notes.map(n => n.id === updated.id ? updated : n) }))
      setEditing(null)
      setError("")
    } catch {
      if (isCurrentNoteScope()) setError("批注保存失败，请检查批注是否已在其他页面更改或删除。")
    } finally {
      setSaving(false)
    }
  }

  function compact() {
    if (!configured || models.status !== "ready" || !messages.length) return
    void run(async request => {
      const mapId = props.getSnapshot().style.id
      setStatus("正在压缩上下文…")
      const { compactHistory } = await import("../lib/ai-context")
      function assertCurrent() {
        assertSession()
        const state = session.getState()
        if (state.messages !== messages || state.profiles[0] !== config || latest.current.getSnapshot().style.id !== mapId)
          throw Error("对话已变更，请重新压缩")
      }
      const stats = trackRun({ signal: request.signal, assertCurrent })
      const next = await compactHistory(config, messages, [], request.signal, [], stats)
      request.signal.throwIfAborted()
      assertCurrent()
      stats.publish("done")
      const last = next.length - 1
      const previous = next[last].compression
      next[last] = { ...next[last], compression: previous ? {
        ...stats.report, steps: [...previous.steps, ...stats.report.steps], ms: previous.ms + stats.report.ms,
      } : stats.report }
      if (chatId && storage) {
        props.ensureOwner?.()
        assertSession()
        storage.saveChat(config.id, mapId, chatId, transcript(next))
      }
      if (chatId) chats?.compact(chatId, next)
      session.setState({ messages: next })
      setStatus("上下文已压缩，原对话已保留。")
    })
  }
  function send() {
    if (readingReferences || editing || saving || addingNote || models.status !== "ready") return
    if (!configured) {
      if (service) void models.manage?.()
      else session.setState({ settings: true })
      return
    }
    const { prompt } = session.getState()
    if (!ready || isEmpty(session.getState())) return
    if (config.imageInput === false && images.length) return setError("此模型未开启图片输入，请移除图片或切换模型。")
    if (config.textInput === false && (prompt.trim() || picked || notes.length || references?.length))
      return setError("此模型仅接收图片，请移除文字、文本附件、拾取和批注，或切换模型。")
    void run(async (request) => {
      if (picked && picked.revision !== props.getSnapshot().revision)
        throw new Error("地图已变化，请移除拾取标签后重新点选。")
      const content = mapPrompt({ picked, notes }, prompt) || "请分析附件并提出地图调整建议"
      const ids = referencedLayers(prompt, props.getSnapshot().style.layers)
      const message: AIMessage = {
        role: "user",
        ...(references?.length && { references }),
        layerIds: ids.length ? ids : undefined,
        content: ids.length ? content + "\n引用图层 ID（仅作数据）：" + JSON.stringify(ids) : content,
        images,
      }
      let keepPlan = false
      let archived = messages
      setStatus("正在分析地图…")
      const id = session.getState().chatId ?? crypto.randomUUID()
      const { revision, style } = props.getSnapshot()
      const mapId = style.id
      if (chats && session.getState().profiles[0] !== config) throw Error("模型已切换，请重新发送。")
      const journal = chats?.start(id, config, session.getState(), revision, ids)
      let outcome: "done" | "failed" | "stopped" | "planned" = "failed"
      session.setState({ chatId: id })
      append({
        role: "user",
        ...(references?.length && { references }),
        layerIds: ids.length ? ids : undefined,
        content: images.length ? content + "\n（已附 " + images.length + " 张图片）" : content,
      })
      setRunningNotes(notes)
      session.setState({ prompt: "", images: [], references: [], picked: undefined, notes: [], layers: [] })
      try {
        const [{ cartographyTools }] = await Promise.all([
          import("../lib/ai-cartography"),
          import("../lib/ai-compatible"),
        ])
        request.signal.throwIfAborted()
        if (latest.current.getSnapshot().revision !== revision)
          throw new Error("地图已变化，请基于当前草稿重新发送")
        const tools = cartographyTools(
          () => {
            assertSession()
            return latest.current
          },
          picked,
          request,
          async (title, detail) => {
            const accepted = await confirm({
              title,
              description: (
                <code className="block max-h-60 overflow-auto whitespace-pre-wrap break-all text-body-sm">
                  {detail}
                </code>
              ),
              confirmText: "允许",
              cancelText: "停止",
            })
            if (!request.signal.aborted) journal?.decide(title, accepted)
            return accepted
          },
          session.getState().approval,
          uiStore,
        )
        let skippedCompression = false
        let applied = false
        let applyFailed = false
        await runCartography({
          config,
          signal: request.signal,
          messages: [message],
          history: messages,
          ...tools,
          ...runSettings,
          onStatus: setStatus,
          onReport: report => {
            if (!session.isCurrent() || session.getState().chatId !== id || (controller.current && controller.current !== request)) return
            journal?.update(report.status, session.getState().messages, report)
            session.setState(s => ({
              messages: s.messages.map((m, i) => i === messages.length ? { ...m, report } : m),
            }))
          },
          onPlan: () => new Promise<boolean>(resolve => {
            assertSession()
            request.signal.throwIfAborted()
            setStatus("")
            function finish(accepted: boolean) {
              request.signal.removeEventListener("abort", cancel)
              setDecide(null)
              if (!request.signal.aborted) journal?.decide("执行方案", accepted)
              keepPlan = !accepted
              resolve(accepted)
            }
            function cancel() { finish(false) }
            request.signal.addEventListener("abort", cancel, { once: true })
            setDecide(() => finish)
          }),
          onUsage: setLiveUsage,
          onCompacting: () => setStatus("正在自动压缩上下文…"),
          onCompressionSkipped: () => {
            skippedCompression = true
            setStatus("未能压缩，正在使用原上下文…")
          },
          onCompacted: next => {
            assertSession()
            archived = next
            session.setState(s => ({ messages: [...next, ...s.messages.slice(messages.length)] }))
            setStatus("上下文已压缩，正在分析地图…")
          },
          execute: (name, args, callId) => {
            setStatus((toolLabels[name] ?? "处理地图") + "…")
            return tools.execute(name, args, callId)
          },
          onToolResult: (name, args, result) => {
            assertSession()
            const step = describeStep(name, args, result)
            if (name === "map_apply_transaction" || name === "map_apply_selection") {
              if (step.error) applyFailed = true
              else if (result && typeof result === "object" && "changed" in result && result.changed === true)
                applied = true
            }
            setStatus("正在分析结果…")
            append({ role: "tool", content: step.title, step })
          },
          onMessage: (text, continuation) => {
            assertSession()
            setStatus("")
            session.setState(s => {
              const last = s.messages.at(-1)
              if (continuation && last?.role === "assistant")
                return { messages: [...s.messages.slice(0, -1), { ...last, content: last.content + text }] }
              return { messages: [...s.messages, { role: "assistant", content: text }] }
            })
          },
        })
        outcome = keepPlan ? "planned" : "done"
        if (keepPlan && isCurrentNoteScope()) {
          session.setState({ prompt, picked, notes, images, references, layers: ids })
          setStatus("")
          return
        }
        if (notes.length && applied && !applyFailed && !request.signal.aborted && isCurrentNoteScope()) {
          try {
            const checkOwner = () => {
              request.signal.throwIfAborted()
              if (!isCurrentNoteScope()) throw new Error("MAP_NOTES_SESSION_CHANGED")
              if (!noteStorage?.notes) latest.current.ensureOwner?.()
            }
            if (noteStorage?.notes) await resolveSubmittedNotes(noteStorage, notes, checkOwner)
            else await markNotesProcessed(mapId, notes, checkOwner, props.noteHost)
          } catch {
            if (!request.signal.aborted) setError("地图修改已应用，批注状态更新失败，请在批注历史中检查。")
          }
        }
        setStatus(skippedCompression ? "本次未能压缩，已使用原上下文。" : "")
      } catch (e) {
        if ((!request.signal.aborted || keepPlan) && session.isCurrent() && session.getState().chatId === id && controller.current === request) {
          session.setState((s) => ({
            prompt,
            layers: ids,
            picked,
            notes,
            images,
            references,
            ...(!chats && s.messages.at(-1)?.role === "user" && !s.messages.at(-1)?.report ? { messages: archived } : {}),
          }))
          setStatus("")
        }
        throw e
      } finally {
        setDecide(null)
        setRunningNotes([])
        const current = session.getState()
        if (journal && session.isCurrent() && current.chatId === id && current.profiles[0] === config)
          journal.update(request.signal.aborted ? "stopped" : outcome, current.messages)
        if (storage && session.isCurrent() && current.chatId === id &&
          current.messages !== messages && current.messages.length) {
          try {
            props.ensureOwner?.()
            assertSession()
            storage.saveChat(config.id, mapId, id, transcript(current.messages))
          } catch {
            setError(service ? "对话保存失败，请稍后重试。" : "对话未写入本机，请检查浏览器存储空间。")
          }
        }
      }
    })
  }
  if (!service && settings) return <ModelSettings session={session} />
  const showImages = !service || (!!config && config.imageInput !== false)
  const canAttach = config?.imageInput !== false && !addingNote && !busy && images.length < MAX_IMAGES
  if (history && chats)
    return (
      <StoredCartographyHistory
        chats={chats}
        session={session}
        revision={props.getSnapshot().revision}
        onBack={() => setHistory(false)}
        onSelect={(restored) => {
          setRunSettings(direct)
          setStatus("")
          setError(restored.invalid.length ? "已失效，请重新添加：" + restored.invalid.join("、") : "")
          session.setState({ ...emptyConversation, chatId: restored.chatId, messages: restored.messages,
            prompt: restored.prompt, notes: restored.notes, images: restored.images, references: restored.references,
            picked: restored.picked, approval: "ask" })
          setHistory(false)
        }}
      />
    )
  if (history && storage)
    return (
      <CartographyHistory
        storage={storage}
        isCurrent={session.isCurrent}
        profile={config}
        map={style.id}
        active={chatId}
        onBack={() => setHistory(false)}
        onDelete={() => session.setState({ approval: "ask", references: [], messages: [], chatId: undefined })}
        onSelect={(chat) => {
          setStatus("")
          setError("")
          setRunSettings(direct)
          session.setState({ approval: "ask", references: [], messages: chat.messages, chatId: chat.id })
          setHistory(false)
        }}
      />
    )

  function closeEditor() {
    draft.close()
    setEditing(null)
  }
  const noteEditor = editing && (
    <>
      <p className="truncate">{noteLabel(editing)}</p>
      <Textarea
        aria-label="批注内容"
        value={noteText}
        readOnly={saving}
        maxLength={4000}
        onChange={e => {
          setNoteText(e.target.value)
          draft.change({ ...editing, text: e.target.value })
        }}
      />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="outline" disabled={saving} onClick={closeEditor}>取消</Button>
        <Button size="sm" disabled={saving || !noteText.trim()} onClick={saveNote}>保存批注</Button>
      </div>
    </>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col text-body-sm">
      {addingNote && props.map && (
        <MapDesignTools
          tab="notes"
          {...props.noteHost}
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
      {editing && isTextNote(editing) && <div className="flex flex-col gap-2 p-3">{noteEditor}</div>}
      {props.map && editing && !isTextNote(editing) && (
        <MapToolPopup map={props.map} anchor={editing.target.anchor} editing saving={saving} onClose={closeEditor}>
          {noteEditor}
        </MapToolPopup>
      )}
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <IconStack2 className="size-4 shrink-0 text-primary" />
        <span className="truncate text-body-md-medium" title={title}>
          {title}
        </span>
        <span className="shrink-0 text-muted-foreground">{style.layers.length} 个图层</span>
        {(storage || chats) && (
          <Button
            size="icon-sm"
            variant="ghost"
            className="ms-auto"
            title="历史对话"
            aria-label="历史对话"
            disabled={busy || !!editing || addingNote || (!chats && !!service && !config)}
            onClick={() => setHistory(true)}
          >
            <IconHistory />
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className={storage || chats ? undefined : "ms-auto"}
          disabled={busy || !!editing || addingNote}
          onClick={() => {
            setRunSettings(direct)
            session.setState({ ...emptyConversation, approval: "ask" })
            setError("")
            setStatus("")
            composer.current?.focus()
          }}
        >
          <IconPlus />
          新对话
        </Button>
      </div>
      <div className="min-h-0 min-w-0 flex-1">
        {messages.length ? (
          <Chat key={chatId} autoScroll defaultScrollPosition="end">
            <ChatThread>
              <ChatViewport aria-label="配图消息">
                <ChatContent aria-label="配图对话">
                  <Transcript messages={messages} decide={decide} />
                </ChatContent>
              </ChatViewport>
              {/* Reserve a row only while reading older messages, clear of task triggers. */}
              <ChatScrollButton
                scrollLabel="回到最新消息"
                behavior={busy ? "instant" : "smooth"}
                className="data-[active=true]:relative data-[active=true]:my-1.5 data-[direction=end]:bottom-0"
              />
            </ChatThread>
          </Chat>
        ) : (
          <div className="flex h-full flex-col overflow-auto px-4 py-3">
            <CartographySuggestions
              onSelect={(text) => {
                session.setState(({ prompt }) => ({ prompt: [prompt, text].filter(Boolean).join("\n") }))
                composer.current?.focus()
              }}
            />
          </div>
        )}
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
              <PromptInputHeader>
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
                    onEdit={props.map || isTextNote(note) ? () => editNote(note) : undefined}
                    label={`批注 · ${note.text}`}
                    details={note.text + "\n\n" + (isTextNote(note) ? noteLabel(note) : note.scope === "location"
                      ? `位置 · ${note.target.anchor.join(", ")}`
                      : pickDetails(note))}
                    disabled={busy || !!editing || addingNote}
                    onRemove={() => session.setState({ notes: notes.filter((n) => n.id !== note.id) })}
                  />
                ))}
                {images.map((img, i) => (
                  <Attachment key={i} className="min-w-0"
                    data={{ type: "file", url: img.data, mediaType: img.data.slice(5).split(";", 1)[0], filename: img.label }}
                    onRemove={() => session.setState({ images: images.filter((_, j) => j !== i) })}>
                    <Dialog>
                      <DialogTrigger
                        aria-label={"放大图片 " + (i + 1)}
                        title="放大预览"
                        className="cursor-zoom-in"
                      >
                        <AttachmentPreview />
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
                    <AttachmentRemove label={"移除图片 " + (i + 1)} disabled={busy} />
                  </Attachment>
                ))}
              </PromptInputHeader>
            )}
            {config?.textInput === false && <span className="px-2 text-body-sm text-muted-foreground">仅限图片输入</span>}
            <PromptInput
              hidePlaceholder={config?.textInput === false || !!picked || notes.length > 0 || images.length > 0}
              session={session}
              composer={composer}
              container={composerBox}
              layers={style.layers}
              disabled={busy || (config?.textInput === false && !session.getState().prompt)}
              onSend={send}
            />
            <PromptInputFooter className="@container flex-wrap">
              <PromptInputTools className="min-w-0 max-w-full flex-wrap gap-1">
                {service?.textAttachments && config && config.textInput !== false && (
                  <CartographyReferences
                    files={references ?? []}
                    onChange={references => session.setState({ references })}
                    disabled={busy || addingNote || !!editing}
                    onError={setError}
                    onReadingChange={setReadingReferences}
                  />
                )}
                {showImages && (
                  <>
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
                          <PromptInputButton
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
                          <PromptInputButton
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
                  </>
                )}
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <PromptInputButton
                        aria-label="添加批注"
                        aria-pressed={addingNote}
                        disabled={!key || config?.textInput === false || !props.map || !ready || busy || !!editing}
                        onClick={() => setAddingNote(active => !active)}
                      />
                    }
                  >
                    <IconMessage />
                  </TooltipTrigger>
                  <TooltipContent>{addingNote ? "退出批注模式 (Esc)" : "在地图上添加批注"}</TooltipContent>
                </Tooltip>
                <RunPicker settings={runSettings} onChange={setRunSettings} disabled={busy || addingNote} />
                <ApprovalPicker session={session} disabled={busy || addingNote} />
              </PromptInputTools>
              <div className="ms-auto flex min-w-0 max-w-full flex-1 items-center justify-end gap-1 basis-48">
                <ContextMeter session={session} live={liveUsage} disabled={busy || addingNote || !!editing} onCompact={compact} />
                <ModelPicker session={session} models={models} busy={busy || addingNote} />
                {busy ? (
                  <PromptInputSubmit status="streaming" aria-label="停止" title="停止" onStop={() => controller.current?.abort()} />
                ) : (
                  <SendButton
                    session={session}
                    configured={configured}
                    ready={!readingReferences && models.status === "ready" && (ready || !configured) && !editing && !addingNote}
                    onSend={send}
                  />
                )}
              </div>
            </PromptInputFooter>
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
  return !s.prompt.trim() && !s.images.length && !s.references?.length && !s.picked && !s.notes.length
}

function PromptInput({
  session,
  ...props
}: Omit<ComponentProps<typeof LayerMentionInput>, "value" | "onChange"> & { session: CartographySession }) {
  const prompt = useStore(session, (s) => s.prompt)
  return <LayerMentionInput {...props} value={prompt} onChange={(prompt) => session.setState({ prompt, layers: referencedLayers(prompt, props.layers) })} />
}

function SendButton({ session, configured, ready, onSend }: {
  session: CartographySession
  configured: boolean
  ready: boolean
  onSend: () => void
}) {
  const empty = useStore(session, isEmpty)
  return (
    <PromptInputSubmit
      aria-label={configured ? "发送" : "设置模型"}
      title={configured ? "发送 (Enter)" : "设置模型"}
      disabled={!ready || (configured && empty)}
      onClick={event => { event.preventDefault(); onSend() }}
    />
  )
}

const UserMessage = memo(function UserMessage({ message }: { message: AIMessage }) {
  const { content, layerIds } = message
  const text = layerIds?.length ? layerMessageText(content, layerIds) : content
  return (
    <ChatMessage from="user">
      {!!layerIds?.length && (
        <MessageHeader role="group" aria-label="引用图层" className="max-w-4/5">
          <div className="flex min-w-0 flex-wrap justify-end gap-1.5">
            {layerIds.map(id => (
              <Tag key={id} color="gray" data-layer-mention={id} className="h-auto max-w-full whitespace-pre-wrap wrap-anywhere">
                @{id}
              </Tag>
            ))}
          </div>
        </MessageHeader>
      )}
      {text && (
        <Bubble>
          <BubbleContent className="whitespace-pre-wrap wrap-anywhere">{text}</BubbleContent>
        </Bubble>
      )}
    </ChatMessage>
  )
})

const Transcript = memo(function Transcript({ messages, decide }: {
  messages: AIMessage[]
  decide: ((accepted: boolean) => void) | null
}) {
  const { scrollToEnd } = useMessageScroller()
  const turns: AIMessage[][] = []
  for (const m of messages) {
    if (!turns.length || m.role === "user") turns.push([])
    turns[turns.length - 1].push(m)
  }
  // A new prompt or an approval needs attention. Let Chat handle streaming and reading older messages.
  const turnCount = turns.length
  useLayoutEffect(() => {
    scrollToEnd({ behavior: "instant" })
  }, [turnCount, decide, scrollToEnd])

  return (
    <>
      {turns.map((turn, index) => {
        const user = turn[0].role === "user" ? turn[0] : undefined
        const report = user?.report
        const reply = turn.slice(user ? 1 : 0)
        const answer = reply.at(-1)
        return (
          <Fragment key={index}>
            {user && (
              <ChatMessageItem messageId={index + "-user"}>
                <UserMessage message={user} />
              </ChatMessageItem>
            )}
            {(reply.length > 0 || report?.plan || !!report?.reviews.length) && (
              <ChatMessageItem messageId={index + "-assistant"}>
                <ChatMessage from="assistant">
                  {report && <ReviewCards report={report} />}
                  <CartographyTrace messages={reply} />
                  {answer?.role === "assistant" && <CartographyAnswer message={answer} />}
                </ChatMessage>
              </ChatMessageItem>
            )}
            {turn.at(-1)?.summary && (
              <ChatMessageItem messageId={index + "-checkpoint"}>
                <Checkpoint>以上对话已压缩</Checkpoint>
              </ChatMessageItem>
            )}
          </Fragment>
        )
      })}
      {decide && (
        <ChatMessageItem messageId="pending-plan">
          <PlanDecision decide={decide} />
        </ChatMessageItem>
      )}
    </>
  )
})

// Keep semantic emphasis and never embed remote links, images or raw model HTML.
const messageFormat = {
  components: { strong: "strong" as const },
  controls: false,
  skipHtml: true,
  rehypePlugins: [],
  disallowedElements: ["img", "a"],
  unwrapDisallowed: true,
}

const CartographyAnswer = memo(function CartographyAnswer({ message }: { message: AIMessage }) {
  return (
    <Bubble variant="ghost">
      <BubbleContent>
        <LazyMessageResponse mode="streaming" retryLabel="重新加载消息格式" {...messageFormat}>
          {message.content}
        </LazyMessageResponse>
      </BubbleContent>
    </Bubble>
  )
})
