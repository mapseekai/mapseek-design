import { useStorageRefresh } from "../lib/workbench-storage"
import type { ChatStorage, ChatHeader } from "../lib/workbench-chat"
import { emptyConversation } from "../lib/store/cartography-session"
import { useCallback, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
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
  const { t, i18n } = useTranslation()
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
        <Button variant="ghost" size="icon-sm" aria-label={t("Back to conversation")} onClick={onBack}>
          <IconArrowLeft />
        </Button>
        <span className="text-body-md-strong">{t("Chat history")}</span>
        <span className="ms-auto truncate text-muted-foreground">{profile?.name}</span>
      </div>
      <p className="text-muted-foreground">
        {t("Continuing a conversation does not restore old maps or image attachments.")}
      </p>
      {(!chats || error) && (
        <p role="alert" className="text-destructive">
          {error || t("Unable to load conversations")}
        </p>
      )}
      {chats?.length === 0 && (
        <div className="my-auto flex flex-col items-center gap-2 text-muted-foreground">
          <IconMessages />
          {t("No chat history yet")}
        </div>
      )}
      <div className="divide-y divide-border">
        {chats?.map((chat) => {
          const title = chat.messages.find((m) => m.role === "user")?.content.split("\n")[0] || t("Map conversation")
          const time = new Date(chat.updated).toLocaleString(i18n.resolvedLanguage || undefined, {
            dateStyle: "short",
            timeStyle: "short",
          })
          const count = chat.messages.filter((m) => m.role === "user").length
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
                    {t(chat.id === active ? "{{time}} · {{count}} turns · Current" : "{{time}} · {{count}} turns", {
                      time,
                      count,
                    })}
                  </span>
                </span>
              </Button>
              <Button
                size="icon-sm"
                variant="destructive-ghost"
                aria-label={t("Delete conversation {{title}}", { title })}
                onClick={async () => {
                  if (
                    profile &&
                    (await confirm({
                      title: t("Delete this conversation?"),
                      description: t("The conversation history will be deleted. The map style will remain unchanged."),
                      confirmText: t("Delete"),
                      cancelText: t("Cancel"),
                    }))
                  ) {
                    try {
                      if (!isCurrent()) return
                      storage.deleteChat(profile.id, map, chat.id)
                      setChats((list) => list?.filter((c) => c.id !== chat.id) ?? null)
                      if (chat.id === active) onDelete()
                    } catch {
                      setError(t("Unable to delete conversation"))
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
  running: "Generating or interrupted", waiting: "Waiting for approval or interrupted", planned: "Plan kept only",
  stopped: "Stopped", done: "Completed", failed: "Failed",
} as const

export function StoredCartographyHistory({ chats, session, profiles, revision, onBack, onSelect }: {
  chats: ChatStorage
  profiles: ModelProfile[]
  session: CartographySession
  revision: number
  onBack(): void
  onSelect(state: OpenChat): void
}) {
  const { t, i18n } = useTranslation()
  const confirm = useConfirm()
  const [rows, setRows] = useState<ChatHeader[]>([])
  const [next, setNext] = useState<string>()
  const [selected, setSelected] = useState<{ header: ChatHeader; state: OpenChat }>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const refresh = useStorageRefresh()
  const [generation, setGeneration] = useState(0)
  const sequence = useRef(0)
  const { chatId } = session.getState()
  const reload = () => setGeneration(n => n + 1)
  const read = useCallback(async (action: () => Promise<() => void>) => {
    const request = ++sequence.current
    setPending(true)
    setError("")
    try {
      const apply = await action()
      if (request === sequence.current && session.isCurrent()) apply()
    } catch {
      if (request === sequence.current && session.isCurrent())
        setError(t("Unable to access conversations. Check sync status and refresh."))
    } finally {
      if (request === sequence.current && session.isCurrent()) setPending(false)
    }
  }, [session, t])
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
        <Button variant="ghost" size="icon-sm" aria-label={t("Back to conversation")} onClick={onBack}><IconArrowLeft /></Button>
        <span className="text-body-md-strong">{t("Chat history")}</span>
        <span className="ms-auto truncate text-muted-foreground">{chats.storage.label}</span>
        <Button variant="ghost" size="sm" onClick={reload}>{t("Refresh")}</Button>
      </div>
      {pending && <output>{t("Loading conversations…")}</output>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {selected ? (
        <>
          <Button variant="ghost" size="sm" onClick={() => setSelected(undefined)}>{t("Back to history list")}</Button>
          <span>{t("{{model}} · Read-only preview", { model: selected.header.value.model })}</span>
          {selected.state.messages.map((message, i) => (
            <div key={i} className="grid gap-1 whitespace-pre-wrap break-all">
              <strong>{message.role === "user" ? t("User") : message.role === "assistant" ? t("Assistant") : t("Map action")}</strong>
              {message.content}
              {message.step && <span>{message.step.error ?? message.step.detail}</span>}
              {message.report?.plan && <p>{message.report.plan.title} · {message.report.plan.summary}</p>}
              {message.report?.reviews.map(review => <p key={review.role}>{review.text}</p>)}
              {message.summary && <p>{t("Compacted summary · {{summary}}", { summary: message.summary })}</p>}
            </div>
          ))}
          {selected.state.attachments.map((file, index) => (
            <span key={index} className="truncate text-muted-foreground">
              {t(
                file.ref ? "{{name}} · Historical attachment, re-add to continue" : "{{name}} · Attachment expired",
                { name: file.name },
              )}
            </span>
          ))}
          {selected.state.runs.map(run => (
            <div key={run.runId} className="grid gap-1 text-muted-foreground">
              <span>{run.model} · {t(phases[run.status])} · {run.report?.steps.reduce((sum, s) => sum + s.totalTokens, 0)} tokens</span>
              {run.decisions.map((decision, i) =>
                <span key={i}>{decision.subject} · {decision.accepted ? t("Allowed") : t("Denied")}</span>)}
            </div>
          ))}
          {selected.header.value.draft && <p className="whitespace-pre-wrap break-all">{t("Draft · {{prompt}}", { prompt: selected.state.prompt })}</p>}
          {!!selected.state.invalid.length && <p role="alert">{t("Expired · {{items}}", { items: selected.state.invalid.join(t(", ")) })}</p>}
          {selected.header.value.draft && (
            <Button size="sm" variant="destructive-ghost" disabled={pending} onClick={() => {
              if (!session.isCurrent()) return
              selected.state.activate()
              const { chatId } = selected.state
              if (session.getState().chatId === chatId) {
                session.setState({ ...emptyConversation, chatId, messages: selected.state.messages, approval: "ask" })
              } else chats.saveDraft(chatId, emptyConversation, available ?? { id: selected.header.value.profileId, model: selected.header.value.model }, [])
              void chats.storage.flush().then(reload, () => setError(t("Unable to discard draft. Check sync status.")))
            }}>{t("Discard draft")}</Button>
          )}
          {available ? (
            <Button disabled={pending} onClick={() => {
              if (!session.isCurrent()) return
              selected.state.activate()
              session.getState().setProfiles([available, ...profiles.filter(p => p.id !== available.id)])
              onSelect(selected.state)
            }}>{selected.header.value.draft ? t("Restore draft") : t("Continue conversation")}</Button>
          ) : <p className="text-muted-foreground">{t("Model is offline. Read-only view.")}</p>}
        </>
      ) : (
        <>
          {!pending && !error && !rows.length && <span>{t("No chat history yet")}</span>}
          {rows.map(row => (
            <div className="flex items-center gap-1" key={row.id}>
              <Button variant={chatId === row.id ? "highlight" : "ghost"} size="item" disabled={pending}
                className="min-w-0 flex-1 justify-start text-start" onClick={() => select(row)}>
                <span className="grid min-w-0 gap-1">
                  <span className="truncate">{row.value.title}</span>
                  <span className="truncate text-muted-foreground">
                    {row.value.model} · {row.value.draft && t("Draft") + " · "}
                    {row.value.status && t(phases[row.value.status])} · {new Date(row.updatedAt).toLocaleString(i18n.resolvedLanguage || undefined)}
                  </span>
                </span>
              </Button>
              <Button size="icon-sm" variant="destructive-ghost" disabled={pending} aria-label={t("Delete conversation {{title}}", { title: row.value.title })}
                onClick={async () => {
                  if (!await confirm({
                    title: t("Delete this conversation?"),
                    description: t("This will delete the conversation and any unsent draft."),
                    confirmText: t("Delete"),
                    cancelText: t("Cancel"),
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
          {next && <Button disabled={pending} variant="outline" size="sm" onClick={() => page(next)}>{t("Load more")}</Button>}
        </>
      )}
    </div>
  )
}
