import type { AIConfig } from "./ai-client"
import { deleteChat, readChats, saveChat } from "./cartography-history"
import type { ModelProfile } from "./store/cartography-session"

export const browserCartographyHistory = { readChats, saveChat, deleteChat }

export type WorkbenchCartographyModel = Pick<AIConfig,
  "contextWindow" | "maxOutputTokens" | "imageInput" | "textInput"
> & {
  id: string
  name: string
  model: string
  /** Used when no previously selected model is available. First marked model wins. */
  isDefault?: boolean
}

export type WorkbenchCartographyRequest = {
  model: WorkbenchCartographyModel
  body: object
  signal: AbortSignal
  /** Shared by the requests in one turn. Use as a WeakMap key for provider continuation state. */
  turn: AbortSignal
}

export type WorkbenchCartography = {
  scopeKey?(): string
  listModels(signal: AbortSignal): Promise<WorkbenchCartographyModel[]>
  request(input: WorkbenchCartographyRequest): Promise<Response>
  formatToolError?(error: unknown): string | undefined
  /** @deprecated A hosted model list is selection-only. This callback is ignored. */
  openSettings?(): void | Promise<void>
  history?: typeof browserCartographyHistory
  textAttachments?: boolean
}

// A refresh may change permissions. Only select from this response, even when
// the previously selected ID or the configured default no longer exists.
export function hostProfiles(service: WorkbenchCartography, models: WorkbenchCartographyModel[], active?: string) {
  const ids = new Set<string>()
  let selected = -1
  const profiles = models.map((model, index) => {
    if (!model.id.trim() || !model.name.trim() || !model.model.trim() || ids.has(model.id))
      throw new Error("Invalid host model list")
    ids.add(model.id)
    if (model.id === active || (selected === -1 && model.isDefault)) selected = index
    return hostModel(service, model)
  })
  if (selected > 0) profiles.unshift(...profiles.splice(selected, 1))
  return profiles
}

export function hostModel(service: WorkbenchCartography, model: WorkbenchCartographyModel): ModelProfile {
  const scope = service.scopeKey?.()
  return {
    id: model.id,
    name: model.name,
    model: model.model,
    contextWindow: model.contextWindow,
    maxOutputTokens: model.maxOutputTokens,
    imageInput: model.imageInput,
    textInput: model.textInput,
    protocol: "openai",
    endpoint: "https://workbench.invalid/v1",
    requiresKey: false,
    apiKey: "",
    formatToolError: service.formatToolError?.bind(service),
    async transport(body, signal, turn) {
      const assertCurrent = () => {
        signal.throwIfAborted()
        if (service.scopeKey?.() !== scope) throw new Error("会话已切换，请重新选择模型。")
      }
      assertCurrent()
      const response = await service.request({ model, body, signal, turn })
      assertCurrent()
      return response
    },
  }
}
