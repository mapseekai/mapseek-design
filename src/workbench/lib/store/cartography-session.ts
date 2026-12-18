import { createStore } from "zustand/vanilla"
import type { AIConfig, AIMessage } from "../ai-client"
import type { PickContext } from "../../components/MapDesignTools"
import type { MapImage } from "../ai-map-runtime"

export type Conversation = {
  prompt: string
  messages: AIMessage[]
  images: MapImage[]
  picked?: PickContext
}
export const emptyConversation: Conversation = { prompt: "", messages: [], images: [], picked: undefined }

// One store per mounted editor. Configuration, keys and map data never enter the saved style.
export function createCartographySession() {
  return createStore<Conversation & { config: AIConfig; settings: boolean }>(() => ({
    ...emptyConversation,
    config: { protocol: "compatible", endpoint: "", apiKey: "", model: "" },
    settings: false,
  }))
}
export type CartographySession = ReturnType<typeof createCartographySession>
