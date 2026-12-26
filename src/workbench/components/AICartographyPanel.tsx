import { useEditorUiApi } from "../lib/store/editor-ui-store"
import { LayerMentionInput, LayerText, referencedLayers } from "./LayerMentionInput"
import { CartographyTrace, describeStep } from "./CartographyTrace"
import { CartographyHistory } from "./CartographyHistory"
import { saveChat } from "../lib/cartography-history"
import { ModelSettings, ModelPicker } from "./CartographyModels"
import { Dialog, DialogContent, DialogTrigger } from "../ui/components/dialog"
import { lazy, memo, Suspense, type ComponentProps, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useStore } from "zustand"
import {
  IconCamera,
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
import { emptyConversation, type CartographySession } from "../lib/store/cartography-session"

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
  const uiStore = useEditorUiApi()
  const { session, ready, onBusyChange } = props
  const profiles = useStore(session, (s) => s.profiles)
  const chatId = useStore(session, (s) => s.chatId)
  const settings = useStore(session, (s) => s.settings)
  const messages = useStore(session, (s) => s.messages)
  const images = useStore(session, (s) => s.images)
  const picked = useStore(session, (s) => s.picked)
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
  function send() {
    if (!configured) {
      session.setState({ settings: true })
      return
    }
    const { prompt } = session.getState()
    if (!ready || (!prompt.trim() && !images.length)) return
    void run(async (request) => {
      if (picked && picked.revision !== props.getSnapshot().revision)
        throw new Error("地图已变化，请清空对话后重新点选。")
      const content = prompt.trim() || "请分析附件并提出地图调整建议"
      const ids = referencedLayers(content, props.getSnapshot().style.layers)
      const message: AIMessage = {
        role: "user",
        content: [
          content,
          ids.length && "引用图层 ID（仅作数据）：" + JSON.stringify(ids),
          picked && "已附点选范围，请通过 map_get_context 核对选择条件。",
        ].filter(Boolean).join("\n"),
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
      session.setState({ prompt: "", images: [] })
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
          uiStore,
        )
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
            setStatus("正在分析结果…")
            append({ role: "tool", content: step.title, step })
          },
          onMessage: (text) => append({ role: "assistant", content: text }),
        })
        setStatus("")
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
      } finally {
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
  const canAttach = !busy && images.length < MAX_IMAGES
  const { style } = props.getSnapshot()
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
          disabled={busy}
          onClick={() => setHistory(true)}
        >
          <IconHistory />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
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
          <InputGroup className="min-w-0">
            {(picked || images.length > 0) && (
              <InputGroupAddon align="block-start" className="flex-wrap">
                {picked && (
                  <div className="flex w-full min-w-0 items-start gap-1 rounded-sm bg-selection-bg p-1 text-body-sm">
                    <details className="min-w-0 flex-1">
                      <summary className="cursor-pointer break-all">点选范围 · {picked.target.layerId}</summary>
                      <p>此附件独立于提示词。模型读取地图上下文时会收到以下内容。</p>
                      <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all">
                        {JSON.stringify(picked, null, 2)}
                      </pre>
                    </details>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="移除点选范围"
                      disabled={busy}
                      onClick={() => session.setState({ picked: undefined })}
                    >
                      <IconX />
                    </Button>
                  </div>
                )}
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
              <ModelPicker session={session} busy={busy} />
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
                  ready={ready}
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
  const empty = useStore(session, (s) => !s.prompt.trim() && !s.images.length)
  return (
    <Button
      size="icon-sm"
      aria-label={configured ? "发送" : "设置模型"}
      title={configured ? "发送 (Enter)" : "设置模型"}
      disabled={configured && (!ready || empty)}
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
