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
  openSettings?(): void | Promise<void>
  history?: typeof browserCartographyHistory
  textAttachments?: boolean
}

export function hostModel(service: WorkbenchCartography, model: WorkbenchCartographyModel): ModelProfile {
  const scope = service.scopeKey?.()
  return {
    ...model,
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
