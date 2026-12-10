import { afterEach, describe, expect, it, vi } from "vitest"

import { createStyleStore } from "./style-store-factory"
import { StyleStore } from "./stylestore"
import { useEditorUiStore } from "./editor-ui-store"

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
})

describe("createStyleStore", () => {
  it.each([true, false])(
    "waits for URL-load approval before replacing the saved style (approve: %s)",
    async (approve) => {
      const saved = { id: "saved", version: 8 as const, name: "Saved", sources: {}, layers: [] }
      const imported = { ...saved, id: "imported", name: "Imported" }
      vi.stubGlobal("window", {
        location: { href: "http://127.0.0.1:8888/?style=https%3A%2F%2Fexample.test%2Fstyle.json" },
        history: { replaceState: vi.fn() },
        localStorage: { length: 0, getItem: () => null },
        confirm: vi.fn(() => false),
      })
      vi.stubGlobal("document", { title: "Muse" })
      vi.spyOn(StyleStore.prototype, "getLatestStyle").mockResolvedValue(saved)
      const fetchStyle = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(imported))
      let resolve!: (value: boolean) => void
      const confirm = vi.fn(
        () =>
          new Promise<boolean>((done) => {
            resolve = done
          }),
      )
      const onChange = vi.fn()
      const loading = createStyleStore(onChange, confirm)
      expect(onChange).not.toHaveBeenCalled()
      expect(fetchStyle).not.toHaveBeenCalled()
      expect(confirm).toHaveBeenCalledOnce()
      resolve(approve)
      await loading
      expect(onChange).toHaveBeenCalledWith(approve ? imported : saved, {
        initialLoad: true,
        save: false,
      })
      expect(fetchStyle).toHaveBeenCalledTimes(approve ? 1 : 0)
    },
  )
})
