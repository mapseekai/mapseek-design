import { createChatStorage } from "../workbench-chat"
import type { StorageSession } from "../workbench-storage"
import type { ApprovalMode } from "../ai-cartography"
import { removeProfileChats } from "../cartography-history"
import { browserCartographyHistory, type WorkbenchCartography } from "../workbench-cartography"
import { z } from "zod"
import { createStore } from "zustand/vanilla"
import type { AIConfig, AIMessage } from "../ai-client"
import type { PickContext } from "../../components/MapDesignTools"
import type { MapNote } from "../map-design-notes"
import type { MapImage } from "../ai-images"

export type MapContext = {
  picked?: PickContext
  notes?: MapNote[]
}

export function mapPrompt({ picked, notes }: MapContext, prompt = "") {
  const parts = []
  if (notes?.length)
    parts.push(`请读取当前图层并处理这些地图批注，先核对目标仍存在：\n${JSON.stringify(notes)}`)
  if (picked) {
    const { target, scope, match } = picked
    parts.push(`请按以下拾取范围修改地图：\n${JSON.stringify({ target, scope, match })}\n要求：`)
  }
  if (prompt.trim()) parts.push(prompt.trim())
  return parts.join("\n")
}

export type Conversation = {
  chatId?: string
  layers?: string[]
  prompt: string
  messages: AIMessage[]
  images: MapImage[]
  references?: { name: string; text: string }[]
  picked?: PickContext
  notes: MapNote[]
}
export const emptyConversation: Conversation = {
  chatId: undefined,
  layers: [],
  prompt: "",
  messages: [],
  images: [],
  references: [],
  picked: undefined,
  notes: [],
}

const storedProfile = z.object({
  id: z.string().uuid(),
  name: z.string(),
  protocol: z.enum(["openai", "anthropic"]),
  endpoint: z.string(),
  model: z.string(),
  requiresKey: z.boolean(),
  contextWindow: z.number().int().positive().optional(),
  maxOutputTokens: z.number().int().positive().optional(),
  textInput: z.boolean().optional(),
  imageInput: z.boolean().optional(),
  reasoningLevels: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
  reasoningIndex: z.number().int().nonnegative().optional(),
})
export type ModelProfile = AIConfig & z.infer<typeof storedProfile>
const storageKey = "mapseek:ai-profiles-v1"
function loadProfiles(): ModelProfile[] {
  try {
    return storedProfile
      .array()
      .parse(JSON.parse(localStorage.getItem(storageKey) ?? "[]"))
      .map((p) => ({ ...p, apiKey: "" }))
  } catch {
    return []
  }
}

type ModelState = {
  approval: ApprovalMode
  profiles: ModelProfile[]
  settings: boolean
  histories: Map<string, Pick<Conversation, "messages" | "chatId">>
  setProfiles: (next: ModelProfile[], settings?: boolean) => void
  temporary: boolean
}

// Active profile first. Only metadata is persisted. Never serialize a config object with a key.
export function createCartographySession(service?: WorkbenchCartography, storage?: StorageSession) {
  const store = createStore<Conversation & ModelState>((set) => ({
    ...emptyConversation,
    profiles: service ? [] : loadProfiles(),
    approval: "ask",
    settings: false,
    histories: new Map(),
    temporary: false,
    setProfiles: (profiles, settings = false) =>
      set((state) => {
        const histories = new Map(state.histories)
        const current = state.profiles[0]
        if (current && !storage?.cartography) histories.set(current.id, { messages: state.messages, chatId: state.chatId })
        let temporary = false
        for (const prior of state.profiles) {
          const next = profiles.find((p) => p.id === prior.id)
          const changed = !next || prior.endpoint !== next.endpoint || prior.protocol !== next.protocol || prior.model !== next.model
          if (changed || (prior.apiKey !== next.apiKey && !(prior.requiresKey && !prior.apiKey)))
            histories.delete(prior.id)
          if (!service && changed && !storage?.cartography) {
            try {
              removeProfileChats(prior.id)
            } catch {
              temporary = true
            }
          }
        }
        if (!service) {
          try {
            localStorage.setItem(storageKey, JSON.stringify(storedProfile.array().parse(profiles)))
          } catch {
            temporary = true
          }
        }
        const next = profiles[0]
        const sameModel = current && next && current.id === next.id && current.endpoint === next.endpoint &&
          current.model === next.model && current.protocol === next.protocol
        return {
          ...(!sameModel && current && storage?.cartography ? emptyConversation : !sameModel && !storage?.cartography && { references: [] }),
          approval: sameModel ? state.approval : "ask",
          profiles,
          settings,
          histories,
          temporary,
          ...(!storage?.cartography && (histories.get(profiles[0]?.id) ?? { messages: [], chatId: undefined })),
        }
      }),
  }))
  const scope = service?.scopeKey?.()
  const lifetime = new AbortController()
  const isCurrent = () => !lifetime.signal.aborted && service?.scopeKey?.() === scope &&
    (!storage?.cartography || storage.isCurrent())
  const chats = storage?.cartography && createChatStorage(storage, isCurrent)
  if (chats) {
    store.subscribe((next, prev) => {
      if (!isCurrent() || next.chatId !== prev.chatId ||
        (next.prompt === prev.prompt && next.images === prev.images && next.references === prev.references &&
         next.picked === prev.picked && next.notes === prev.notes &&
         !(next.profiles[0] && !prev.profiles[0] && next.chatId))) return
      if (!next.chatId && !next.prompt && !next.picked && !next.images.length && !next.notes.length && !next.references?.length) return
      const id = next.chatId ?? crypto.randomUUID()
      if (!next.chatId) store.setState({ chatId: id })
      chats.saveDraft(id, next, next.profiles[0], next.layers ?? [])
    })
  }
  return Object.assign(store, {
    service,
    chats,
    history: chats ? undefined : service ? service.history : browserCartographyHistory,
    lifetime,
    isCurrent,
  })
}
export type CartographySession = ReturnType<typeof createCartographySession>
