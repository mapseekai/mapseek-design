import { z } from "zod"
import i18n from "../i18n"
import { MapStyleEditInputSchema } from "../../style-edit"
import { reportSchema, type Report } from "./ai-run"
import { MAX_IMAGE_BYTES, MAX_IMAGES, type MapImage } from "./ai-images"
import type { AIMessage } from "./ai-client"
import type { Conversation, ModelProfile } from "./store/cartography-session"
import type { RecordChange, StorageSession, StoredRecord } from "./workbench-storage"
import { readSubmittedNote } from "./workbench-annotations"

const { target, scope, match } = MapStyleEditInputSchema.shape
const composer = z.object({
  prompt: z.string(),
  layerIds: z.array(z.string()),
  picked: z.object({ target, scope, match, revision: z.number() }).optional(),
  revisionId: z.string().optional(),
  notes: z.array(z.object({ id: z.string(), version: z.string().optional() })),
  files: z.array(z.object({
    type: z.enum(["image", "text"]), name: z.string(), ref: z.string().optional(),
  })).max(MAX_IMAGES + 3),
})
const model = z.object({ profileId: z.string(), model: z.string() })
const status = reportSchema.shape.status
const chat = model.extend({
  kind: z.literal("chat"), title: z.string(), draft: z.boolean(), turns: z.number(),
  status: status.optional(),
})
const draft = composer.extend({ kind: z.literal("composer"), chatId: z.string() })
const turn = model.extend({
  kind: z.literal("run"), chatId: z.string(), runId: z.string(), status,
  revisionId: z.string().optional(), revision: z.number(),
  decisions: z.array(z.object({ subject: z.string(), accepted: z.boolean() })),
  report: reportSchema.optional(),
})
const message = z.object({
  kind: z.literal("message"), chatId: z.string(), runId: z.string(), index: z.number().int().nonnegative(),
  role: z.enum(["user", "assistant", "tool"]), content: z.string(), input: composer.optional(),
  layerIds: z.array(z.string()).optional(), summary: z.string().optional(), compression: reportSchema.optional(),
  step: z.object({ name: z.string(), title: z.string(), detail: z.string(), error: z.string().optional() }).optional(),
})
export type WorkbenchChat = z.infer<typeof chat | typeof draft | typeof turn | typeof message>
export type ChatHeader = StoredRecord<z.infer<typeof chat>>
type Turn = z.infer<typeof turn>
type Message = z.infer<typeof message>
type Composer = z.infer<typeof composer>
type Change = RecordChange<WorkbenchChat>

function decodeImage(data: string) {
  const raw = atob(data.slice(data.indexOf(",") + 1))
  return new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))], { type: "image/png" })
}

async function restoreInput(storage: StorageSession, input: Composer) {
  const images: MapImage[] = []
  const references: Conversation["references"] = []
  const notes: Conversation["notes"] = []
  const invalid: string[] = []
  for (const { id, version } of input.notes) {
    const note = storage.notes ? await readSubmittedNote(storage, id) : null
    if (note && !note.resolved && note.version === version) notes.push(note)
    else invalid.push(i18n.t("Note {{id}}", { id }))
  }
  for (const { type, name, ref } of input.files) {
    try {
      if (!ref || !storage.download) throw Error()
      const blob = await storage.download(ref)
      if (type === "text" && blob.size <= 32768 && references.length < 3) {
        references.push({ name, text: await blob.text() })
      } else if (type === "image" && blob.type === "image/png" && blob.size <= MAX_IMAGE_BYTES && images.length < MAX_IMAGES) {
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.onerror = reject
          reader.readAsDataURL(blob)
        })
        images.push({ label: name, data })
      } else invalid.push(name)
    } catch {
      invalid.push(name)
    }
  }
  return { prompt: input.prompt, picked: input.picked, notes, images, references, invalid }
}

export function createChatStorage(storage: StorageSession, current: () => boolean) {
  if (!storage.cartography) throw Error(i18n.t("Chat storage is not configured"))
  const records = storage.cartography
  const pickedAt = new WeakMap<NonNullable<Conversation["picked"]>, string | undefined>()
  const uploads = new WeakMap<object, Promise<string>>()
  const headers = new Map<string, z.infer<typeof chat>>()
  const messageIndex = new Map<string, Message[]>()
  function check() {
    if (!current()) throw Error(i18n.t("Conversation has switched"))
  }
  function file(source: MapImage | { name: string; text: string }) {
    const image = "data" in source
    const name = image ? source.label : source.name
    const type = image ? "image" as const : "text" as const
    if (!storage.upload) return { type, name }
    let upload = uploads.get(source)
    if (!upload) {
      const blob = image ? decodeImage(source.data) : new Blob([source.text], { type: "text/plain" })
      upload = storage.upload(blob, name)
      uploads.set(source, upload)
      void upload.catch(() => uploads.delete(source))
    }
    return upload.then(ref => ({ type, name, ref }))
  }
  function capture(state: Conversation, layerIds: string[]) {
    const picked = state.picked
    if (picked && !pickedAt.has(picked)) pickedAt.set(picked, storage.currentRevisionId)
    const input: Composer = composer.parse({
      prompt: state.prompt, notes: state.notes.map(({ id, version }) => ({ id, version })),
      revisionId: picked ? pickedAt.get(picked) : storage.currentRevisionId, layerIds, picked, files: [],
    })
    const sources = [...state.images, ...(state.references ?? [])]
    if (!sources.length) return input
    const files = sources.map(source => Promise.resolve(file(source)).catch(() => "data" in source
      ? { type: "image" as const, name: source.label }
      : { type: "text" as const, name: source.name }))
    return Promise.all(files).then(files => ({ ...input, files }))
  }
  // Queue attachment-dependent edits in order. StorageSession owns delivery, retries and idempotency.
  let pending: Promise<void> | undefined
  function write(changes: Change[], input?: Composer | Promise<Composer>) {
    const commit = (saved?: Composer) => {
      if (!current()) return
      if (saved) {
        for (const { value } of changes) {
          if (value?.kind === "message") value.input = saved
          if (value?.kind === "composer") Object.assign(value, saved)
        }
      }
      // The shared session owns retries and exposes conflicts to both panels.
      void records.write(changes).catch(() => {})
    }
    if (!pending && !(input instanceof Promise)) return commit(input)
    const next = Promise.all([pending, input]).then(([, saved]) => commit(saved))
    pending = next
    storage.defer(next)
    void next.finally(() => { if (pending === next) pending = undefined })
  }
  function header(id: string, profile: Pick<ModelProfile, "id" | "model"> | undefined, title: string, hasDraft: boolean, state?: Turn["status"]) {
    const previous = headers.get(id)
    const value: z.infer<typeof chat> = {
      kind: "chat", profileId: profile?.id ?? "", model: profile?.model ?? "",
      title: (previous?.turns ? previous.title : title.trim().split("\n")[0].slice(0, 100)) || i18n.t("Map chat"),
      draft: hasDraft, turns: previous?.turns ?? 0, status: state ?? previous?.status,
    }
    headers.set(id, value)
    return { id, group: "chats", value }
  }
  function saveDraft(id: string, state: Conversation, profile: Pick<ModelProfile, "id" | "model"> | undefined, layerIds: string[]) {
    const hasDraft = !!(state.prompt || state.picked || state.notes.length || state.images.length || state.references?.length)
    if (!hasDraft && !headers.get(id)?.draft) return
    const item = header(id, profile, state.prompt, hasDraft)
    const input = hasDraft ? capture(state, layerIds) : undefined
    write([
      hasDraft || item.value.turns ? item : { id, value: null },
      { id: "composer:" + id, group: id, value: hasDraft ? {
        kind: "composer", chatId: id, prompt: state.prompt, layerIds, notes: [], files: [],
      } : null },
    ], input)
  }
  function messages(id: string, list: AIMessage[], runId?: string): Change[] {
    const previous = messageIndex.get(id) ?? []
    const changes: Change[] = []
    list.forEach((item, index) => {
      const prior = previous[index]
      if (prior && item.summary === prior.summary && item.compression === prior.compression &&
        (item.role === "user" || item.content === prior.content)) return
      if (!prior && !runId) throw Error(i18n.t("Missing run ID"))
      const value: Message = {
        kind: "message", chatId: id, index, runId: prior?.runId ?? String(runId),
        role: item.role, content: prior?.content ?? item.content, layerIds: item.layerIds,
        summary: item.summary, compression: item.compression && reportSchema.parse({ ...item.compression, reason: undefined }), input: prior?.input,
      }
      if (item.role === "assistant") value.content = item.content
      if (item.step) value.step = { name: item.step.name, title: item.step.title,
        detail: item.step.error ? "" : item.step.detail, error: item.step.error ? i18n.t("Execution failed") : undefined }
      previous[index] = value
      changes.push({ id: id + ":" + index, group: id, value })
    })
    messageIndex.set(id, previous)
    return changes
  }
  function start(id: string, profile: ModelProfile, state: Conversation, revision: number, layerIds: string[]) {
    const runId = crypto.randomUUID()
    const run: Turn = { kind: "run", chatId: id, runId, profileId: profile.id, model: profile.model,
      status: "running", revision, revisionId: storage.currentRevisionId, decisions: [] }
    const item = header(id, profile, state.prompt, false, "running")
    item.value.turns++
    const user = { role: "user" as const, content: state.prompt || i18n.t("Map context or attachments"), layerIds }
    write([item, { id: "composer:" + id, value: null }, { id: runId, group: id, value: structuredClone(run) },
      ...messages(id, [...state.messages, user], runId)], capture(state, layerIds))
    function update(status: Turn["status"], list: AIMessage[], report?: Report) {
      if (!current()) return
      run.status = status
      if (report) run.report = reportSchema.parse({ ...report, reason: undefined })
      if (run.report) run.report.status = status
      const head = header(id, profile, state.prompt, headers.get(id)?.draft ?? false, status)
      write([head, { id: runId, group: id, value: structuredClone(run) }, ...messages(id, list, runId)])
    }
    return {
      decide(subject: string, accepted: boolean) {
        run.decisions.push({ subject, accepted })
      },
      update,
    }
  }
  async function list(cursor?: string) {
    const page = await records.list({ group: "chats", cursor, limit: 20 }, "preview")
    check()
    return { next: page.next, items: page.items.map(record => ({ ...record, value: chat.parse(record.value) })) }
  }
  async function load(header: ChatHeader) {
    const items: StoredRecord<WorkbenchChat>[] = []
    let cursor: string | undefined
    do {
      const page = await records.list({ group: header.id, cursor, limit: 50 }, "preview")
      check()
      for (const record of page.items) {
        if (record.value.kind === "chat" || record.value.chatId !== header.id) throw Error(i18n.t("Inconsistent chat records"))
        items.push(record)
      }
      cursor = page.next
    } while (cursor)
    const latest = await records.read(header.id, "preview")
    check()
    if (latest?.version !== header.version) throw Error(i18n.t("Conversation was updated. Please refresh and retry."))
    return items
  }
  async function open(header: ChatHeader, revision: number, preview = false) {
    const items = await load(header)
    const runs = new Map<string, Turn>()
    const saved: Message[] = []
    let input: Composer | undefined
    for (const { value } of items) {
      if (value.kind === "run") runs.set(value.runId, turn.parse(value))
      if (value.kind === "composer") input = draft.parse(value)
      if (value.kind === "message") saved.push(message.parse(value))
    }
    saved.sort((a, b) => a.index - b.index)
    const messages: AIMessage[] = saved.map((m, index) => {
      const run = runs.get(m.runId)
      if (!run || index !== m.index) throw Error(i18n.t("Missing chat record"))
      const report = run.report
      return {
        role: m.role, content: m.content, layerIds: m.layerIds, summary: m.summary, compression: m.compression,
        step: m.step, report: m.role === "user" && report
          ? { ...report, status: run.status === "running" || run.status === "waiting" ? "stopped" : run.status } : undefined,
      }
    })
    const state = await restoreInput(storage, input ?? { prompt: "", layerIds: [], files: [], notes: [] })
    if (state.picked) {
      const matchingRevision = input?.revisionId
        ? input.revisionId === storage.currentRevisionId
        : !storage.currentRevisionId && state.picked.revision === revision
      if (matchingRevision) {
        state.picked.revision = revision
        pickedAt.set(state.picked, input?.revisionId)
      } else {
        state.invalid.push(i18n.t("Map selection"))
        state.picked = undefined
      }
    }
    check()
    const previous = await records.read(header.id, "preview")
    check()
    if (previous?.version !== header.version) throw Error(i18n.t("Conversation was updated. Please refresh and retry."))
    function activate() {
      check()
      headers.set(header.id, header.value)
      records.setBase(header.id, header.version)
      records.setBase("composer:" + header.id, null)
      for (const item of items) records.setBase(item.id, item.version)
      messageIndex.set(header.id, saved)
    }
    if (!preview) activate()
    const attachments = saved.flatMap(m => m.input?.files ?? [])
    return { ...state, chatId: header.id, messages, runs: Array.from(runs.values()), attachments, activate }
  }
  async function remove(header: ChatHeader) {
    const items = await load(header)
    check()
    await records.write([header, ...items].map(({ id, version }) => ({ id, expectedVersion: version, value: null })))
    headers.delete(header.id)
    messageIndex.delete(header.id)
  }
  return { storage, list, open, remove, saveDraft, start,
    compact(id: string, list: AIMessage[]) {
      const changes = messages(id, list)
      if (changes.length) write(changes)
    },
  }
}
export type ChatStorage = ReturnType<typeof createChatStorage>
