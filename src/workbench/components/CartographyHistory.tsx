import { useStorageRefresh } from "../lib/workbench-storage"
import type { ChatStorage, ChatHeader } from "../lib/workbench-chat"
import { emptyConversation } from "../lib/store/cartography-session"
import { useCallback, useEffect, useRef, useState } from "react"
import { IconArrowLeft, IconTrash, IconMessages } from "@tabler/icons-react"
import { useConfirm } from "../ui/components/confirm-dialog"
import { Button } from "../ui/components/button"
import type { ChatRecord } from "../lib/cartography-history"
import type { CartographySession, ModelProfile } from "../lib/store/cartography-session"

export function CartographyHistory({
  storage,
  isCurrent,
  profile,
  map,
  active,
  onSelect,
  onBack,
  onDelete,
}: {
  storage: NonNullable<CartographySession["history"]>
  isCurrent(): boolean
  profile?: ModelProfile
  map: string
  active?: string
  onSelect: (chat: ChatRecord) => void
  onBack: () => void
  onDelete: () => void
}) {
  const confirm = useConfirm()
  const [chats, setChats] = useState(() => {
    try {
      return profile && isCurrent() ? storage.readChats(profile.id, map) : []
    } catch {
      return null
    }
  })
  const [error, setError] = useState("")
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 text-body-sm">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon-sm" aria-label="返回对话" onClick={onBack}>
          <IconArrowLeft />
        </Button>
        <span className="text-body-md-strong">历史对话</span>
        <span className="ms-auto truncate text-muted-foreground">{profile?.name}</span>
      </div>
      <p className="text-muted-foreground">
        继续对话不会恢复旧地图或图片附件。
      </p>
      {(!chats || error) && (
        <p role="alert" className="text-destructive">
          {error || "无法读取对话"}
        </p>
      )}
      {chats?.length === 0 && (
        <div className="my-auto flex flex-col items-center gap-2 text-muted-foreground">
          <IconMessages />
          暂无历史对话
        </div>
      )}
      <div className="divide-y divide-border">
        {chats?.map((chat) => {
          const title = chat.messages.find((m) => m.role === "user")?.content.split("\n")[0] || "地图对话"
          return (
            <div key={chat.id} className="flex items-center gap-1 py-1">
              <Button
                variant={chat.id === active ? "highlight" : "ghost"}
                size="item"
                className="min-w-0 flex-1 justify-start text-start"
                onClick={() => onSelect(chat)}
              >
                <span className="grid min-w-0 gap-1">
                  <span className="truncate" title={title}>
                    {title}
                  </span>
                  <span className="truncate text-body-sm text-muted-foreground">
                    {new Date(chat.updated).toLocaleString("zh-CN", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}{" "}
                    · {chat.messages.filter((m) => m.role === "user").length} 轮
                    {chat.id === active ? " · 当前" : ""}
                  </span>
                </span>
              </Button>
              <Button
                size="icon-sm"
                variant="destructive-ghost"
                aria-label={"删除对话 " + title}
                onClick={async () => {
                  if (
                    profile &&
                    (await confirm({
                      title: "删除这条对话？",
                      description: "对话记录将被删除，地图样式保持不变。",
                      confirmText: "删除",
                      cancelText: "取消",
                    }))
                  ) {
                    try {
                      if (!isCurrent()) return
                      storage.deleteChat(profile.id, map, chat.id)
                      setChats((list) => list?.filter((c) => c.id !== chat.id) ?? null)
                      if (chat.id === active) onDelete()
                    } catch {
                      setError("无法删除对话")
                    }
                  }
                }}
              >
                <IconTrash />
              </Button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

type OpenChat = Awaited<ReturnType<ChatStorage["open"]>>
const phases = {
  running: "生成中或已中断", waiting: "等待确认或已中断", planned: "仅保留方案",
  stopped: "已停止", done: "已完成", failed: "失败",
}

export function StoredCartographyHistory({ chats, session, revision, onBack, onSelect }: {
  chats: ChatStorage
  session: CartographySession
  revision: number
  onBack(): void
  onSelect(state: OpenChat): void
}) {
  const confirm = useConfirm()
  const [rows, setRows] = useState<ChatHeader[]>([])
  const [next, setNext] = useState<string>()
  const [selected, setSelected] = useState<{ header: ChatHeader; state: OpenChat }>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const refresh = useStorageRefresh()
  const [generation, setGeneration] = useState(0)
  const sequence = useRef(0)
  const { profiles, chatId } = session.getState()
  const reload = () => setGeneration(n => n + 1)
  const read = useCallback(async (action: () => Promise<() => void>) => {
    const request = ++sequence.current
    setPending(true)
    setError("")
    try {
      const apply = await action()
      if (request === sequence.current && session.isCurrent()) apply()
    } catch {
      if (request === sequence.current && session.isCurrent()) setError("无法访问对话，请检查同步状态后刷新。")
    } finally {
      if (request === sequence.current && session.isCurrent()) setPending(false)
    }
  }, [session])
  const page = useCallback((cursor?: string) => {
    void read(async () => {
      const result = await chats.list(cursor)
      return () => {
        setRows(previous => cursor ? [...previous, ...result.items] : result.items)
        setNext(result.next)
        setSelected(undefined)
      }
    })
  }, [chats, read])
  useEffect(() => {
    const signal = new AbortController()
    queueMicrotask(() => {
      if (!signal.signal.aborted) page()
    })
    const requests = sequence
    return () => {
      signal.abort()
      requests.current++
    }
  }, [page, refresh, generation])
  function select(header: ChatHeader) {
    void read(async () => {
      const state = await chats.open(header, revision, true)
      return () => setSelected({ header, state })
    })
  }
  const available = selected && profiles.find(p =>
    (!selected.header.value.profileId && !selected.header.value.turns) ||
    (p.id === selected.header.value.profileId && p.model === selected.header.value.model))
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 text-body-sm">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon-sm" aria-label="返回对话" onClick={onBack}><IconArrowLeft /></Button>
        <span className="text-body-md-strong">历史对话</span>
        <span className="ms-auto truncate text-muted-foreground">{chats.storage.label}</span>
        <Button variant="ghost" size="sm" onClick={reload}>刷新</Button>
      </div>
      {pending && <output>正在加载对话…</output>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {selected ? (
        <>
          <Button variant="ghost" size="sm" onClick={() => setSelected(undefined)}>返回历史列表</Button>
          <span>{selected.header.value.model} · 只读预览</span>
          {selected.state.messages.map((message, i) => (
            <div key={i} className="grid gap-1 whitespace-pre-wrap break-all">
              <strong>{message.role === "user" ? "用户" : message.role === "assistant" ? "助手" : "地图操作"}</strong>
              {message.content}
              {message.step && <span>{message.step.error ?? message.step.detail}</span>}
              {message.report?.plan && <p>{message.report.plan.title} · {message.report.plan.summary}</p>}
              {message.report?.reviews.map(review => <p key={review.role}>{review.text}</p>)}
              {message.summary && <p>压缩摘要 · {message.summary}</p>}
            </div>
          ))}
          {selected.state.attachments.map((file, index) => (
            <span key={index} className="truncate text-muted-foreground">
              {file.name} · {file.ref ? "历史附件，继续对话需重新添加" : "附件已失效"}
            </span>
          ))}
          {selected.state.runs.map(run => (
            <div key={run.runId} className="grid gap-1 text-muted-foreground">
              <span>{run.model} · {phases[run.status]} · {run.report?.steps.reduce((sum, s) => sum + s.totalTokens, 0)} tokens</span>
              {run.decisions.map((decision, i) =>
                <span key={i}>{decision.subject} · {decision.accepted ? "已允许" : "未允许"}</span>)}
            </div>
          ))}
          {selected.header.value.draft && <p className="whitespace-pre-wrap break-all">草稿 · {selected.state.prompt}</p>}
          {!!selected.state.invalid.length && <p role="alert">已失效 · {selected.state.invalid.join("、")}</p>}
          {selected.header.value.draft && (
            <Button size="sm" variant="destructive-ghost" disabled={pending} onClick={() => {
              if (!session.isCurrent()) return
              selected.state.activate()
              const { chatId } = selected.state
              if (session.getState().chatId === chatId) {
                session.setState({ ...emptyConversation, chatId, messages: selected.state.messages, approval: "ask" })
              } else chats.saveDraft(chatId, emptyConversation, available ?? { id: selected.header.value.profileId, model: selected.header.value.model }, [])
              void chats.storage.flush().then(reload, () => setError("无法放弃草稿，请检查同步状态。"))
            }}>放弃草稿</Button>
          )}
          {available ? (
            <Button disabled={pending} onClick={() => {
              if (!session.isCurrent()) return
              selected.state.activate()
              session.getState().setProfiles([available, ...profiles.filter(p => p.id !== available.id)])
              onSelect(selected.state)
            }}>{selected.header.value.draft ? "恢复草稿" : "继续对话"}</Button>
          ) : <p className="text-muted-foreground">模型已下线，仅可查看。</p>}
        </>
      ) : (
        <>
          {!pending && !error && !rows.length && <span>暂无历史对话</span>}
          {rows.map(row => (
            <div className="flex items-center gap-1" key={row.id}>
              <Button variant={chatId === row.id ? "highlight" : "ghost"} size="item" disabled={pending}
                className="min-w-0 flex-1 justify-start text-start" onClick={() => select(row)}>
                <span className="grid min-w-0 gap-1">
                  <span className="truncate">{row.value.title}</span>
                  <span className="truncate text-muted-foreground">
                    {row.value.model} · {row.value.draft && "草稿 · "}
                    {row.value.status && phases[row.value.status]} · {new Date(row.updatedAt).toLocaleString("zh-CN")}
                  </span>
                </span>
              </Button>
              <Button size="icon-sm" variant="destructive-ghost" disabled={pending} aria-label={"删除对话 " + row.value.title}
                onClick={async () => {
                  if (!await confirm({
                    title: "删除这条对话？", description: "将删除这条对话及未发送的草稿。", confirmText: "删除", cancelText: "取消",
                  }) || !session.isCurrent()) return
                  void read(async () => {
                    await chats.remove(row)
                    return () => {
                      if (row.id === session.getState().chatId) session.setState({ ...emptyConversation, approval: "ask" })
                      reload()
                    }
                  })
                }}>
                <IconTrash />
              </Button>
            </div>
          ))}
          {next && <Button disabled={pending} variant="outline" size="sm" onClick={() => page(next)}>更多对话</Button>}
        </>
      )}
    </div>
  )
}
