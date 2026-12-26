import type { ApprovalMode } from "../ai-cartography"
import { removeProfileChats } from "../cartography-history"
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
  prompt: string
  messages: AIMessage[]
  images: MapImage[]
  picked?: PickContext
  notes: MapNote[]
}
export const emptyConversation: Conversation = {
  chatId: undefined,
  prompt: "",
  messages: [],
  images: [],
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
export function createCartographySession() {
  return createStore<Conversation & ModelState>((set) => ({
    ...emptyConversation,
    profiles: loadProfiles(),
    approval: "ask",
    settings: false,
    histories: new Map(),
    temporary: false,
    setProfiles: (profiles, settings = false) =>
      set((state) => {
        const histories = new Map(state.histories)
        const current = state.profiles[0]
        if (current) histories.set(current.id, { messages: state.messages, chatId: state.chatId })
        let temporary = false
        for (const prior of state.profiles) {
          const next = profiles.find((p) => p.id === prior.id)
          if (
            !next ||
            prior.endpoint !== next.endpoint ||
            prior.protocol !== next.protocol ||
            prior.model !== next.model ||
            (prior.apiKey !== next.apiKey && !(prior.requiresKey && !prior.apiKey))
          )
            histories.delete(prior.id)
          if (
            !next ||
            prior.endpoint !== next.endpoint ||
            prior.protocol !== next.protocol ||
            prior.model !== next.model
          ) {
            try {
              removeProfileChats(prior.id)
            } catch {
              temporary = true
            }
          }
        }
        try {
          localStorage.setItem(storageKey, JSON.stringify(storedProfile.array().parse(profiles)))
        } catch {
          temporary = true
        }
        const next = profiles[0]
        const sameModel = current && next && current.id === next.id && current.endpoint === next.endpoint &&
          current.model === next.model && current.protocol === next.protocol
        return {
          approval: sameModel ? state.approval : "ask",
          profiles,
          settings,
          histories,
          temporary,
          ...(histories.get(profiles[0]?.id) ?? { messages: [], chatId: undefined }),
        }
      }),
  }))
}
export type CartographySession = ReturnType<typeof createCartographySession>
