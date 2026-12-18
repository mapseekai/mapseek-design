// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { MapResources } from "./map-resources"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const url = "https://example.test/planet"
const response = (policy = "max-age=600") =>
  new Response('{"tiles":[]}', { headers: { "cache-control": policy } })

it("shares a staggered anonymous TileJSON request without sharing mutable objects", async () => {
  vi.useFakeTimers()
  const resources = new MapResources(source => source === url)
  const fetch = vi.fn(async () => response())
  vi.stubGlobal("fetch", fetch)
  const editor = await resources.get(url, false)
  vi.advanceTimersByTime(1500)
  const request = resources.transform(url, "Source", { url })
  const map = await resources.load(request, new AbortController())
  expect(map.data).toEqual(editor.data)
  expect(map.data).not.toBe(editor.data)
  expect(fetch).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(5000)
  await resources.get(url, false)
  expect(fetch).toHaveBeenCalledTimes(2)
})

it("shares sprite bytes in either order and leaves other requests alone", async () => {
  const resources = new MapResources(() => false)
  const fetch = vi.fn(async () => new Response("png"))
  vi.stubGlobal("fetch", fetch)
  const request = resources.transform("/sprite.png", "SpriteImage", { url: "/sprite.png" })
  const map = resources.load({ ...request, type: "image" }, new AbortController())
  const editor = await resources.get("/sprite.png", true)
  expect((await map).data).toEqual(await (editor.data as Blob).arrayBuffer())
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(resources.transform(url, "Source", { url })).toEqual({ url })
  expect(resources.transform(url, "Tile", { url })).toEqual({ url })
  const pm = { url: "pmtiles://example" }
  expect(resources.transform(pm.url, "Source", pm)).toBe(pm)
})

it("separates credentials, skips private responses and retries errors", async () => {
  const resources = new MapResources(() => true)
  const fetch = vi.fn(async () => response("private, max-age=600"))
    .mockRejectedValueOnce(new Error("offline"))
  vi.stubGlobal("fetch", fetch)
  await expect(resources.get(url, false)).rejects.toThrow("offline")
  await Promise.all([
    resources.get(url, false),
    resources.get(url, false, { credentials: "include" }),
    resources.get(url, false, { headers: { Authorization: "token" } }),
  ])
  await resources.get(url, false)
  expect(fetch).toHaveBeenCalledTimes(5)
})

it("aborts the network only after the last consumer cancels", async () => {
  const resources = new MapResources(() => true)
  const fetch = vi.fn((_url: string, _init: RequestInit) => new Promise<Response>(() => {}))
  vi.stubGlobal("fetch", fetch)
  const first = new AbortController()
  const second = new AbortController()
  const a = resources.get(url, false, { signal: first.signal })
  const b = resources.get(url, false, { signal: second.signal })
  first.abort()
  await expect(a).rejects.toMatchObject({ name: "AbortError" })
  expect(fetch.mock.calls[0][1].signal?.aborted).toBe(false)
  expect(fetch).toHaveBeenCalledTimes(1)
  second.abort()
  fetch.mockResolvedValueOnce(response())
  const replacement = resources.get(url, false)
  expect(fetch).toHaveBeenCalledTimes(2)
  await expect(b).rejects.toMatchObject({ name: "AbortError" })
  expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true)
  expect((await replacement).data).toEqual({ tiles: [] })
  resources.clear()
})
