import { createContext } from "react"
import type { RequestParameters, ResourceType } from "maplibre-gl"

type Resource = { data: object; cacheControl?: string | null; expires?: string | null }
type Recent = { until: number; resource: Resource; timer: ReturnType<typeof setTimeout> }
type Pending = { controller: AbortController; users: number; result: Promise<Resource> }

let nextProtocol = 0

// Style preparation can delay the renderer by several seconds. Allow a brief handoff
// of fresh anonymous responses without keeping an editor-wide copy of every atlas.
export class MapResources {
  private recent = new Map<string, Recent>()
  private pending = new Map<string, Pending>()
  readonly protocol = `mapseek-resource-${++nextProtocol}`

  constructor(private isTileJson: (url: string) => boolean) {}

  transform(original: string, type: ResourceType | undefined, request: RequestParameters) {
    if (
      type !== "SpriteImage" && type !== "SpriteJSON" &&
      !(type === "Source" && this.isTileJson(original))
    ) return request
    if ((request.method && request.method !== "GET") || request.body || request.collectResourceTiming)
      return request
    const url = new URL(request.url, document.baseURI)
    if (!["https:", "http:"].includes(url.protocol)) return request
    return { ...request, url: `${this.protocol}://${url.href}` }
  }

  load = async (request: RequestParameters, { signal }: AbortController) => {
    const url = request.url.slice(this.protocol.length + 3)
    const image = request.type === "image"
    const { data, ...expiry } = await this.get(url, image, { ...request, signal })
    // MapLibre merges source options into TileJSON in place. Never hand it the editor's copy.
    return { ...expiry, data: image ? await (data as Blob).arrayBuffer() : structuredClone(data) }
  }

  private evict(key: string) {
    clearTimeout(this.recent.get(key)?.timer)
    this.recent.delete(key)
  }

  async get(url: string, image: boolean, init: RequestInit = {}): Promise<Resource> {
    const { signal } = init
    signal?.throwIfAborted()
    const headers = new Headers(init.headers)
    if (!headers.has("accept")) headers.set("accept", image ? "image/webp,*/*" : "application/json")
    const target = new URL(url, document.baseURI)
    const key = JSON.stringify([
      target.href, image, [...headers], init.credentials ?? "same-origin",
      init.cache ?? "default", init.mode ?? "cors", init.referrerPolicy, init.referrer,
      init.redirect, init.integrity, init.method ?? "GET",
    ])
    if ((init.body !== undefined && init.body !== null) || (init.method && init.method !== "GET"))
      return this.fetchResource(url, image, init)
    const previous = this.recent.get(key)
    if (previous && previous.until > Date.now()) return previous.resource
    if (previous) this.evict(key)
    let job = this.pending.get(key)
    if (!job) {
      const controller = new AbortController()
      const started = Date.now()
      const result = this.fetchResource(url, image, { ...init, headers, signal: controller.signal })
        .then(resource => {
          if (!controller.signal.aborted && target.origin !== location.origin &&
              !target.search && init.credentials !== "include" && (!init.cache || init.cache === "default") &&
              [...headers.keys()].every(name => name === "accept")) {
            const policy = resource.cacheControl ?? ""
            const seconds = Number(policy.match(/(?:^|,)\s*max-age=(\d+)\s*(?:,|$)/i)?.[1])
            const until = started + Math.min(5000, (seconds - resource.age) * 1000)
            if (until > Date.now() && !/private|no-cache|no-store/i.test(policy)) {
              if (this.recent.size >= 12) {
                const oldest = this.recent.keys().next().value
                if (oldest !== undefined) this.evict(oldest)
              }
              const timer = setTimeout(() => this.recent.delete(key), until - Date.now())
              this.recent.set(key, { until, resource, timer })
            }
          }
          return resource
        })
      job = { controller, users: 0, result }
      this.pending.set(key, job)
    }

    job.users++
    let released = false
    const release = () => {
      if (released) return
      released = true
      if (--job.users === 0 && this.pending.get(key) === job) {
        this.pending.delete(key)
        if (signal?.aborted) job.controller.abort()
      }
    }
    let abort: (() => void) | undefined
    try {
      if (!signal) return await job.result
      return await Promise.race([
        job.result,
        new Promise<never>((_, reject) => {
          abort = () => {
            release()
            reject(signal.reason)
          }
          signal.addEventListener("abort", abort, { once: true })
        }),
      ])
    } finally {
      if (abort) signal?.removeEventListener("abort", abort)
      release()
    }
  }

  private async fetchResource(url: string, image: boolean, init: RequestInit) {
    const response = await fetch(url, init)
    if (!response.ok) throw new Error(`Map resource HTTP ${response.status}`)
    return {
      data: image ? await response.blob() : await response.json(),
      age: Number(response.headers?.get("age") ?? 0),
      cacheControl: response.headers?.get("cache-control"),
      expires: response.headers?.get("expires"),
    }
  }

  clear() {
    for (const job of this.pending.values()) job.controller.abort()
    for (const entry of this.recent.values()) clearTimeout(entry.timer)
    this.recent.clear()
    this.pending.clear()
  }
}

export const MapResourcesContext = createContext<MapResources | null>(null)
