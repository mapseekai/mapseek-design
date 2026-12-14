import { expect, it, vi } from "vitest"
import { mapNotesStorageKeys, readMapNotes } from "./map-design-notes"

it("uses a local namespace per style and returns an empty list for a new style", () => {
  const storage = { getItem: vi.fn(() => null) }
  vi.stubGlobal("localStorage", storage)
  try {
    const first = mapNotesStorageKeys("first")
    if (!first) throw new Error("Expected storage keys for first")
    expect(first.current).not.toBe(mapNotesStorageKeys("second")?.current)
    expect(readMapNotes(first)).toEqual([])
    expect(storage.getItem).toHaveBeenCalledOnce()
    expect(storage.getItem).toHaveBeenCalledWith(first.current)
  } finally {
    vi.unstubAllGlobals()
  }
})
