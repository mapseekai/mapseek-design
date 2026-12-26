// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { loadStyleUrl } from "../url"
import { StyleStore } from "./stylestore"

vi.mock("../url", () => ({ loadStyleUrl: vi.fn() }))

beforeEach(() => window.localStorage.clear())
afterEach(() => {
  window.localStorage.clear()
  vi.restoreAllMocks()
  window.sessionStorage.clear()
})

describe("StyleStore", () => {
  it.each([0, 1, 3])(
    "purges all %i adjacent style keys and retains unrelated storage",
    async (count) => {
      const fallback = { id: "default", version: 8 as const, sources: {}, layers: [] }
      vi.mocked(loadStyleUrl).mockResolvedValue(fallback)
      for (let i = 0; i < count; i++) {
        window.localStorage.setItem(
          `mapseek-design:style:${i}`,
          JSON.stringify({ ...fallback, id: `${i}` }),
        )
      }
      window.localStorage.setItem("mapseek-design:latest_style", "0")
      window.localStorage.setItem("ms_token", "retain-session")
      const store = new StyleStore()
      store.purge()
      expect(Object.keys(window.localStorage)).toEqual(["ms_token"])
      expect(await store.getLatestStyle()).toEqual(fallback)
    },
  )

  it("ignores unrelated keys when discovering saved styles", () => {
    window.localStorage.setItem("mapseek-design:latest_style", "s")
    window.localStorage.setItem("other:style:s", "untouched")
    window.localStorage.setItem("mapseek-design:style:s", "{}")
    expect(new StyleStore().mapStyles).toEqual(["s"])
  })

  it("propagates quota failures without erasing existing drafts", () => {
    window.localStorage.setItem("mapseek-design:style:old", "saved draft")
    const store = new StyleStore()
    const error = new DOMException("Storage full", "QuotaExceededError")
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw error
    })
    expect(() => store.save({ id: "new", version: 8, sources: {}, layers: [] })).toThrow(error)
    expect(window.localStorage.getItem("mapseek-design:style:old")).toBe("saved draft")
  })
})

describe("local draft credentials", () => {
  const metadata = { attribution: { keep: true }, other_access_token: "unrelated" }
  const clean = { id: "a", version: 8 as const, sources: {}, layers: [], metadata }
  const live = { ...clean, metadata: {
    ...metadata,
    "maputnik:openmaptiles_access_token": "fake-1",
    "maputnik:stadia_access_token": "fake-2",
    "maputnik:locationiq_access_token": "fake-3",
    "maputnik:thunderforest_access_token": "fake-4",
  } }

  it("keeps the last valid credentials for this session and strips invalid recovery text", async () => {
    const store = new StyleStore()
    expect(store.save(live, "valid")).toEqual(live)
    const invalid = { ...live, metadata: { ...live.metadata, "maputnik:stadia_access_token": "fake-5" } }
    expect(store.save(invalid, "invalid")).toEqual(invalid)
    expect(live.metadata["maputnik:stadia_access_token"]).toBe("fake-2")
    expect(JSON.stringify(localStorage)).not.toContain("fake-")
    const recovery = vi.fn()
    expect(await new StyleStore(undefined, recovery).getLatestStyle()).toEqual(live)
    expect(recovery).toHaveBeenCalledWith(JSON.stringify(clean))
    sessionStorage.clear()
    expect(await new StyleStore().getLatestStyle()).toEqual(clean)
  })

  it("migrates inactive drafts and backups while preserving damaged text and unrelated keys", async () => {
    localStorage.setItem("mapseek-design:style:a", JSON.stringify(live))
    localStorage.setItem("mapseek-design:invalid:a", JSON.stringify(live))
    localStorage.setItem("mapseek-design:latest_style", "broken")
    localStorage.setItem("mapseek-design:style:broken", "{")
    localStorage.setItem("other", JSON.stringify(live))
    expect(await new StyleStore().getLatestStyle()).toEqual(live)
    for (const kind of ["style", "invalid"]) {
      expect(localStorage.getItem(`mapseek-design:${kind}:a`)).toBe(JSON.stringify(clean))
    }
    expect(localStorage.getItem("mapseek-design:style:broken")).toBe("{")
    expect(localStorage.getItem("other")).toBe(JSON.stringify(live))
  })

  it("isolates drafts, forgets cleared tokens and purges only draft session keys", async () => {
    const store = new StyleStore()
    sessionStorage.setItem("unrelated", "keep")
    store.save(live)
    const other = { ...clean, id: "other" }
    store.save(other)
    expect(await store.getLatestStyle()).toEqual(other)
    store.save(clean)
    expect(await store.getLatestStyle()).toEqual(clean)
    store.save(live)
    store.purge()
    expect(Object.keys(sessionStorage)).toEqual(["unrelated"])
  })

  it("saves a sanitized draft even when session storage is blocked", async () => {
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => { throw new Error("blocked") })
    const store = new StyleStore()
    expect(store.save(live)).toEqual(live)
    expect(await store.getLatestStyle()).toEqual(clean)
  })
})

it("enumerates the whole ID and recovers it when both newer drafts are unreadable", async () => {
  const store = new StyleStore()
  for (const id of ["city:2026", "B", "C"]) store.save({ id, version: 8, sources: {}, layers: [] })
  localStorage.setItem("other:style:x:y", "{}")
  localStorage.setItem("mapseek-design:style:", "{}")
  expect(store.mapStyles.sort()).toEqual(["B", "C", "city:2026"])
  for (const id of ["B", "C"]) localStorage.setItem("mapseek-design:style:" + id, "{")
  const before = { ...localStorage }
  expect(await new StyleStore().getLatestStyle()).toMatchObject({ id: "city:2026" })
  expect({ ...localStorage }).toEqual(before)
})
