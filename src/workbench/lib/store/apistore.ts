import style, { parseImportedStyle } from "../style"
import { format } from "@maplibre/maplibre-gl-style-spec"
import ReconnectingWebSocket from "reconnecting-websocket"
import type { StyleStorage, OnStyleChangedCallback, StyleSpecificationWithId } from "../definitions"

export type ApiStyleStoreOptions = {
  onLocalStyleChange?: OnStyleChangedCallback
  onError?: (error: unknown) => void
}

export class ApiStyleStore implements StyleStorage {
  private readonly localUrl = `http://localhost:${window.location.port}`
  private readonly websocketUrl = `ws://localhost:${window.location.port}/ws`
  private latestStyleId?: string
  private connection?: ReconnectingWebSocket
  private writes = Promise.resolve()

  constructor(private readonly opts: ApiStyleStoreOptions) {}

  async init(): Promise<void> {
    const response = await fetch(this.localUrl + "/styles", { mode: "cors" })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const ids: unknown = await response.json()
    if (!Array.isArray(ids) || typeof ids[0] !== "string" || !ids[0]) {
      throw new Error("No latest style available.")
    }
    this.latestStyleId = ids[0]
  }

  notifyLocalChanges() {
    this.dispose()
    const connection = new ReconnectingWebSocket(this.websocketUrl)
    this.connection = connection
    connection.onmessage = (event) => {
      if (this.connection !== connection) return
      let incoming: StyleSpecificationWithId
      try {
        incoming = parseImportedStyle(JSON.parse(event.data))
      } catch (error) {
        this.opts.onError?.(error)
        return
      }
      this.opts.onLocalStyleChange?.(incoming)
    }
  }

  dispose() {
    if (!this.connection) return
    this.connection.onmessage = null
    this.connection.close()
    this.connection = undefined
  }

  async getLatestStyle(): Promise<StyleSpecificationWithId> {
    if (!this.latestStyleId) throw new Error("No latest style available.")
    const response = await fetch(this.localUrl + "/styles/" + encodeURIComponent(this.latestStyleId), {
      mode: "cors",
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return parseImportedStyle(await response.json())
  }

  save(mapStyle: StyleSpecificationWithId): Promise<StyleSpecificationWithId> {
    const body = format(style.stripAccessTokens(style.replaceAccessTokens(mapStyle)))
    const write = this.writes.then(async () => {
      const response = await fetch(this.localUrl + "/styles/" + encodeURIComponent(mapStyle.id), {
        method: "PUT",
        mode: "cors",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body,
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
    })
    this.writes = write.catch(() => {})
    return write.then(() => mapStyle)
  }
}
