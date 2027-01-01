// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { searchPlaces, type SearchConfig } from "./place-search"

const config: SearchConfig = {
  provider: "amap", keys: { amap: "amap-key", baidu: "baidu-key", google: "google-key" },
  region: "北京", endpoint: "https://example.org/places",
}
const signal = new AbortController().signal
afterEach(() => vi.unstubAllGlobals())

function reply(data: unknown) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(data))
  vi.stubGlobal("fetch", fetch)
  return fetch
}

it.each(["amap", "baidu"] as const)("normalizes %s points to WGS84", async provider => {
  const fetch = reply(provider === "amap"
    ? { status: "1", pois: [{ name: "天安门", location: "116.40324,39.90940" }] }
    : { status: 0, results: [{ name: "天安门", location: { lng: 116.40961, lat: 39.91574 } }] })
  const [result] = await searchPlaces({ ...config, provider }, "天安门", signal)
  expect(result.center[0]).toBeCloseTo(116.397, 3)
  expect(result.center[1]).toBeCloseTo(39.908, 3)
  const url = new URL(String(fetch.mock.calls[0][0]))
  expect(url.searchParams.get(provider === "amap" ? "key" : "ak")).toBe(config.keys[provider])
  if (provider === "baidu") expect(url.searchParams.get("region")).toBe("北京")
})

it("uses Google Text Search and preserves longitude first", async () => {
  const fetch = reply({ places: [{ displayName: { text: "London" }, location: { longitude: -0.1, latitude: 51.5 } }] })
  const places = await searchPlaces({ ...config, provider: "google" }, "London", signal)
  expect(places).toEqual([{ label: "London", center: [-0.1, 51.5] }])
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: "POST", headers: { "X-Goog-Api-Key": "google-key" }, signal })
})

it("never falls back to another service for missing or rejected keys", async () => {
  const fetch = reply({ status: "0" })
  await expect(searchPlaces({ ...config, keys: { ...config.keys, amap: "" } }, "北京", signal)).rejects.toThrow()
  expect(fetch).not.toHaveBeenCalled()
  await expect(searchPlaces(config, "北京", signal)).rejects.toThrow()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it("preserves custom GeoJSON bounds without forwarding any provider key", async () => {
  const fetch = reply({ features: [{ properties: { name: "Area" }, bbox: [1, 2, 3, 4] }] })
  const places = await searchPlaces({ ...config, provider: "custom" }, "Area", signal)
  expect(places[0]).toEqual({ label: "Area", center: [2, 3], bbox: [1, 2, 3, 4] })
  expect(String(fetch.mock.calls[0][0])).toBe("https://example.org/places?q=Area&format=geojson&limit=5")
  expect(fetch.mock.calls[0][1]?.headers).toBeUndefined()
})

it("keeps keys and custom URLs out of saved preferences and other editors", async () => {
  const { createSearchStore } = await import("./place-search")
  const store = createSearchStore()
  store.setState(config)
  const other = createSearchStore().getState()
  expect(other.provider).toBe("amap")
  expect(other.keys.amap).toBe("")
  expect(other.endpoint).toBe("")
  localStorage.removeItem("mapseek-design:place-search")
})

it("sends native Baidu parameters to a proxy without forwarding the AK", async () => {
  const fetch = reply({ status: 0, results: [] })
  await searchPlaces({ ...config, provider: "baidu", proxies: { baidu: "/api/baidu" } }, "北京", signal)
  const url = new URL(String(fetch.mock.calls[0][0]))
  expect(url.pathname).toBe("/api/baidu")
  expect(url.searchParams.get("query")).toBe("北京")
  expect(url.searchParams.has("ak")).toBe(false)
})
