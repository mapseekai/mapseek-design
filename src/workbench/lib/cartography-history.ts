import { reportSchema } from "./ai-run"
import { z } from "zod"
import type { AIMessage } from "./ai-client"

const record = z.object({
  id: z.string().uuid(),
  updated: z.number(),
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant", "tool"]),
      content: z.string(),
      report: reportSchema.optional(),
      compression: reportSchema.optional(),
      summary: z.string().optional(),
      layerIds: z.array(z.string()).optional(),
      step: z
        .object({ name: z.string(), title: z.string(), detail: z.string(), error: z.string().optional() })
        .optional(),
    }),
  ),
})
export type ChatRecord = z.infer<typeof record>
const root = "mapseek:chat:v1:"
const prefix = (profile: string, map: string) => root + profile + ":" + encodeURIComponent(map) + ":"
export function readChats(profile: string, map: string): ChatRecord[] {
  const start = prefix(profile, map)
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(start))
    .flatMap((k) => {
      try {
        const saved = record.parse(JSON.parse(localStorage.getItem(k) ?? "null"))
        return k === start + saved.id ? [saved] : []
      } catch {
        return []
      }
    })
    .sort((a, b) => b.updated - a.updated)
}
export function deleteChat(profile: string, map: string, id: string) {
  localStorage.removeItem(prefix(profile, map) + id)
}
export function removeProfileChats(profile: string) {
  for (const k of Object.keys(localStorage))
    if (k.startsWith(root + profile + ":")) localStorage.removeItem(k)
}
export function saveChat(profile: string, map: string, id: string, messages: AIMessage[]) {
  const item = record.parse({ id, updated: Date.now(), messages })
  localStorage.setItem(prefix(profile, map) + id, JSON.stringify(item))
}
