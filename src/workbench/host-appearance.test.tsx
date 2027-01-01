// @vitest-environment jsdom
import { act, waitFor, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { mountDesignWorkbench, setWorkbenchLocale, type WorkbenchHost, type WorkbenchTheme } from "./index"

vi.mock("./components/MapMaplibreGl", () => ({ default: () => null }))

const cleanups: Array<() => void> = []

afterEach(async () => {
  for (const dispose of cleanups.splice(0)) dispose()
  await setWorkbenchLocale("en")
})

it("syncs host-controlled theme and locale dynamically via host.environment?.subscribe without leaking to documentElement", async () => {
  const root = document.createElement("div")
  document.body.append(root)
  const docDarkBefore = document.documentElement.classList.contains("dark")

  let theme: WorkbenchTheme = "light"
  let locale = "en"
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of listeners) listener()
  }

  const savedStyle = { version: 8 as const, id: "appearance-test", name: "Demo", sources: {}, layers: [] }
  const host: WorkbenchHost = {
    environment: {
      theme: () => theme,
      locale: () => locale,
      subscribe(listener) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    },
    document: {
      async open(_changed, _confirm, _initial, { open }) {
        open({ savedStyle })
        return { save: vi.fn(), getLatestStyle: async () => savedStyle }
      },
      save: vi.fn(),
    },
    rendering: { MapView: () => null },
  }

  let unmount!: () => void
  await act(async () => {
    unmount = mountDesignWorkbench(root, undefined, host)
  })
  cleanups.push(() => {
    act(() => unmount())
    root.remove()
  })

  const ui = within(root)
  expect(root.classList.contains("light")).toBe(true)
  expect(root.classList.contains("dark")).toBe(false)
  expect(document.documentElement.classList.contains("dark")).toBe(docDarkBefore)
  await waitFor(() => expect(ui.getByRole("button", { name: "Save" })).toBeTruthy())

  act(() => {
    theme = "dark"
    locale = "zh-CN"
    notify()
  })

  await waitFor(() => expect(root.classList.contains("dark")).toBe(true))
  expect(root.classList.contains("light")).toBe(false)
  expect(document.documentElement.classList.contains("dark")).toBe(docDarkBefore)
  await waitFor(() => expect(ui.getByRole("button", { name: "保存" })).toBeTruthy())

  act(() => {
    theme = "light"
    locale = "en-US"
    notify()
  })

  await waitFor(() => expect(root.classList.contains("light")).toBe(true))
  await waitFor(() => expect(ui.getByRole("button", { name: "Save" })).toBeTruthy())
})
