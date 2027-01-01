import { createStore } from "zustand/vanilla"

export const providers = {
  osm: "OpenStreetMap (Nominatim)",
  amap: "Amap",
  baidu: "Baidu Maps",
  google: "Google Places",
  custom: "Custom GeoJSON",
}
export type Provider = keyof typeof providers
type Commercial = Exclude<Provider, "osm" | "custom">
export type SearchConfig = {
  provider: Provider
  keys: Record<Commercial, string>
  proxies?: Partial<Record<Commercial, string>>
  endpoint: string
  region: string
}

const preference = "mapseek-design:place-search"
export function createSearchStore() {
  const defaults: SearchConfig = { provider: "osm", keys: { amap: "", baidu: "", google: "" }, endpoint: "", region: "" }
  try {
    const saved = JSON.parse(localStorage.getItem(preference) ?? "{}")
    if (typeof saved.provider === "string" && Object.hasOwn(providers, saved.provider)) defaults.provider = saved.provider
    if (typeof saved.region === "string") defaults.region = saved.region
  } catch { /* Storage can be disabled. */ }
  const store = createStore<SearchConfig>(() => defaults)
  store.subscribe(({ provider, region }) => {
    try {
      localStorage.setItem(preference, JSON.stringify({ provider, region }))
    } catch { /* Keep settings usable in memory. */ }
  })
  return store
}

export function customUrl(endpoint: string) {
  try {
    const url = new URL(endpoint, location.origin)
    if (!/^(https?:\/\/|\/(?!\/))/i.test(endpoint.trim()) || url.username || url.password) return
    if (url.protocol === "https:" || (url.protocol === "http:" && url.origin === location.origin)) return url
  } catch { /* Incomplete URL. */ }
}

export type Place = {
  label: string
  center: [number, number]
  bbox?: [number, number, number, number]
}

export type WorkbenchPlaceSearch = {
  scopeKey?(): string
  attribution?: string
  /** Return WGS84 longitude/latitude pairs and optional [west, south, east, north] bounds. */
  search(request: { query: string; limit: number; signal: AbortSignal }): Promise<readonly Place[]>
}

export async function searchHostPlaces(service: WorkbenchPlaceSearch, query: string, signal: AbortSignal) {
  const limit = 5
  const results = await service.search({ query, limit, signal })
  return results.slice(0, limit).map(({ label, center, bbox }) => {
    if (typeof label !== "string" || !label.trim() || !Array.isArray(center) ||
        center.length !== 2 || !point(...center)) throw Error("Invalid place")
    if (bbox !== undefined && (!Array.isArray(bbox) || bbox.length !== 4 ||
        !point(bbox[0], bbox[1]) || !point(bbox[2], bbox[3]) || bbox[1] > bbox[3])) {
      throw Error("Invalid bounds")
    }
    return { label, center, bbox }
  })
}

function point(x: unknown, y: unknown): [number, number] | undefined {
  if (typeof x === "number" && typeof y === "number" && Math.abs(x) <= 180 && Math.abs(y) <= 90) return [x, y]
}

type Feature = {
  properties?: { display_name?: string; name?: string }
  geometry?: { coordinates?: number[] }
  place_name?: string
  text?: string
  center?: number[]
  bbox?: number[]
}

function geoPlace(feature: Feature): Place[] {
  const label = feature.properties?.display_name || feature.properties?.name || feature.place_name || feature.text
  const coords = feature.center ?? feature.geometry?.coordinates
  const box = feature.bbox
  const bbox: Place["bbox"] = box?.length === 4 && point(box[0], box[1]) && point(box[2], box[3])
    && box[0] <= box[2] && box[1] <= box[3] ? [box[0], box[1], box[2], box[3]] : undefined
  const center = point(coords?.[0], coords?.[1]) ?? (bbox && point((bbox[0]+bbox[2])/2, (bbox[1]+bbox[3])/2))
  return center && typeof label === "string" ? [{ label, center, bbox }] : []
}

export function configured({ provider, endpoint, keys, proxies }: SearchConfig) {
  if (provider === "osm") return true
  if (provider === "custom") return !!customUrl(endpoint)
  const proxy = proxies?.[provider]?.trim()
  return proxy ? !!customUrl(proxy) : !!keys[provider].trim()
}

async function request(url: URL, signal: AbortSignal, options?: RequestInit) {
  const response = await fetch(url, { ...options, signal, redirect: "error" })
  if (!response.ok) throw Error("Search failed")
  return response.json()
}

type Poi = { name: string; address?: string; location?: string | { lng: number; lat: number } }
type GooglePlace = { displayName?: { text?: string }; formattedAddress?: string; location?: { longitude: number; latitude: number } }

let lastRequest = -Infinity
export async function searchPlaces(config: SearchConfig, query: string, signal: AbortSignal): Promise<Place[]> {
  const { provider, keys, endpoint, region } = config
  if (provider === "osm" || provider === "custom") {
    const url = provider === "osm" ? new URL("https://nominatim.openstreetmap.org/search") : customUrl(endpoint)
    if (!url) throw Error("Invalid URL")
    if (provider === "osm") {
      const now = Date.now()
      if (now - lastRequest < 1000) throw Error("Rate limited")
      lastRequest = now
    }
    url.searchParams.set("q", query)
    url.searchParams.set("format", "geojson")
    url.searchParams.set("limit", "5")
    const data = await request(url, signal)
    if (!Array.isArray(data.features)) throw Error("Invalid GeoJSON")
    return data.features.flatMap(geoPlace).slice(0, 5)
  }
  if (!configured(config)) throw Error("Invalid search configuration")
  const proxy = customUrl(config.proxies?.[provider] ?? "")
  // A proxy supplies its own credentials. Never forward the direct API key.
  const key = keys[provider].trim()
  if (provider === "google") {
    const data = await request(proxy ?? new URL("https://places.googleapis.com/v1/places:searchText"), signal, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(proxy ? {} : { "X-Goog-Api-Key": key }),
        "X-Goog-FieldMask": "places.displayName,places.formattedAddress,places.location" },
      body: JSON.stringify({ textQuery: query, pageSize: 5 }),
    })
    if (data.error) throw Error("Google Places error")
    return (data.places ?? []).flatMap((p: GooglePlace) => {
      const center = point(p.location?.longitude, p.location?.latitude)
      const label = [p.displayName?.text, p.formattedAddress].filter(Boolean).join(" · ")
      return center && label ? [{ label, center }] : []
    }).slice(0, 5)
  }

  const amap = provider === "amap"
  const url = proxy ?? new URL(amap ? "https://restapi.amap.com/v5/place/text" : "https://api.map.baidu.com/place/v2/search")
  const params = amap
    ? { keywords: query, page_size: "5" }
    : { query, region: region.trim() || "全国", output: "json", page_size: "5" }
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value)
  if (!proxy) url.searchParams.set(amap ? "key" : "ak", key)
  const data = await request(url, signal)
  if (amap ? data.status !== "1" : data.status !== 0) throw Error("Place service error")
  const pois: Poi[] = amap ? data.pois : data.results
  const { default: crs } = await import("gcoord")
  return pois.flatMap(({ name, address, location }) => {
    const pair = typeof location === "string"
      ? location.split(",").map(value => value.trim() ? Number(value) : NaN)
      : [location?.lng, location?.lat]
    const coords = point(pair[0], pair[1])
    if (!coords || !name) return []
    const center = crs.transform(coords, amap ? crs.GCJ02 : crs.BD09, crs.WGS84)
    return [{ label: typeof address === "string" && address ? name + " · " + address : name, center }]
  }).slice(0, 5)
}
