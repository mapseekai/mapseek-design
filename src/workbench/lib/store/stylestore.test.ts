// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { loadStyleUrl } from "../url"
import { StyleStore } from "./stylestore"

vi.mock("../url", () => ({ loadStyleUrl: vi.fn() }))

beforeEach(() => window.localStorage.clear())
afterEach(() => {
  window.localStorage.clear()
  vi.restoreAllMocks()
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
