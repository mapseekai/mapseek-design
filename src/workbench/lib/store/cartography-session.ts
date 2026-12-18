import { removeProfileChats } from "../cartography-history"
import { z } from "zod"
import { createStore } from "zustand/vanilla"
import type { AIConfig, AIMessage } from "../ai-client"
import type { PickContext } from "../../components/MapDesignTools"
import type { MapImage } from "../ai-map-runtime"

export type Conversation = {
  chatId?: string
  prompt: string
  messages: AIMessage[]
  images: MapImage[]
  picked?: PickContext
}
export const emptyConversation: Conversation = {
  chatId: undefined,
  prompt: "",
  messages: [],
  images: [],
  picked: undefined,
}

const storedProfile = z.object({
  id: z.string().uuid(),
  name: z.string(),
  protocol: z.enum(["openai", "anthropic"]),
  endpoint: z.string(),
  model: z.string(),
  requiresKey: z.boolean(),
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
        return {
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
