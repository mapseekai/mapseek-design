// @vitest-environment jsdom
import { act, fireEvent, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { mountDesignWorkbench, type WorkbenchHost, type MapNote } from "./index"

vi.mock("./components/MapMaplibreGl", () => ({ default: () => null }))

const style = { version: 8 as const, id: "city", sources: {}, layers: [] }
function note(text: string): MapNote {
  return { id: "same", text, scope: "location", target: { anchor: [0, 0] }, resolved: false }
}

const cleanup: (() => void)[] = []
afterEach(() => {
  cleanup.splice(0).forEach(stop => stop())
  for (const key of ["host:a", "host:b", "host:custom", "mapseek-design:notes:city", "mapseek-design:notes:other"])
    localStorage.removeItem(key)
  vi.unstubAllGlobals()
})

async function mount(key: string | null, readNotes?: () => MapNote[]) {
  const root = document.createElement("div")
  document.body.append(root)
  let notify!: () => void
  const host: WorkbenchHost = {
    ui: {
      toolsLabel: "Tools",
      onPrompt: vi.fn(),
      toolbar: {
        primary: ({ editor: app }) => <button type="button" onClick={() => app.setMapTool("notes")}>Notes</button>,
      },
    },
    document: {
      open: async changed => {
        changed(style)
        return { save: vi.fn(), getLatestStyle: async () => style }
      },
      save: vi.fn(),
      onSaved: vi.fn(),
      notes: { noteKey: () => key, readNotes },
    },
    rendering: { transformRequest: url => ({ url }), MapView: () => null },
    resources: { fonts: { labels: async () => undefined } },
    environment: {
      subscribe(listener) {
        notify = listener
        return vi.fn()
      },
    },
  }
  let unmount!: () => void
  await act(async () => { unmount = mountDesignWorkbench(root, style, host) })
  cleanup.push(() => { act(() => unmount()); root.remove() })
  const ui = within(root)
  fireEvent.click(ui.getByText("Notes"))
  await ui.findByLabelText("Notes timeline", {}, { timeout: 5000 })
  return { ui, switchTo(next: string | null) { key = next; notify() } }
}

it("isolates equal style and note IDs across roots and clears selection on scope changes", async () => {
  localStorage.setItem("host:a", JSON.stringify([note("first project")]))
  localStorage.setItem("host:b", JSON.stringify([note("second project")]))
  localStorage.setItem("mapseek-design:notes:city", JSON.stringify([note("standalone")]))
  localStorage.setItem("mapseek-design:notes:other", JSON.stringify([note("orphan")]))
  const a = await mount("host:a")
  const b = await mount("host:b")
  expect(a.ui.getByText("first project")).toBeTruthy()
  expect(b.ui.getByText("second project")).toBeTruthy()
  expect(a.ui.queryByText("second project")).toBeNull()
  fireEvent.click(a.ui.getByLabelText("Select note 1"))
  expect(a.ui.getByLabelText("Select note 1").getAttribute("aria-checked")).toBe("true")
  act(() => a.switchTo("host:b"))
  expect(a.ui.getByText("second project")).toBeTruthy()
  expect(a.ui.getByLabelText("Select note 1").getAttribute("aria-checked")).toBe("false")
  act(() => a.switchTo(null))
  expect(a.ui.queryByText("second project")).toBeNull()
  expect(a.ui.queryByText("standalone")).toBeNull()
  expect(a.ui.queryByText("orphan")).toBeNull()
  expect(b.ui.getByText("second project")).toBeTruthy()
})

it("merges against the current host reader and leaves the independent style alone", async () => {
  const initial = [note("host snapshot")]
  const current = [...initial, { ...note("concurrent addition"), id: "other" }]
  const reader = vi.fn(() => initial)
  const { ui } = await mount("host:custom", reader)
  expect(ui.getByText("host snapshot")).toBeTruthy()
  reader.mockReturnValue(current)
  await act(async () => { fireEvent.click(ui.getByText("Mark as resolved")) })
  expect(JSON.parse(localStorage.getItem("host:custom") ?? "null")).toEqual([
    { ...initial[0], resolved: true }, current[1],
  ])
  expect(localStorage.getItem("mapseek-design:notes:city")).toBeNull()
})

it("discards a queued write after returning to the original key", async () => {
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  const locks = {
    request: vi.fn(async (_key: string, commit: () => void) => {
      await blocked
      return commit()
    }),
  }
  vi.stubGlobal("navigator", { ...navigator, locks })
  const original = JSON.stringify([note("delayed")])
  localStorage.setItem("host:a", original)
  localStorage.setItem("host:b", original)
  const a = await mount("host:a")
  fireEvent.click(a.ui.getByText("Mark as resolved"))
  expect(locks.request).toHaveBeenCalledOnce()
  await act(async () => {
    a.switchTo("host:b")
    a.switchTo("host:a")
    release()
    await blocked
  })
  expect(localStorage.getItem("host:a")).toBe(original)
  expect(localStorage.getItem("host:b")).toBe(original)
  expect(a.ui.getByText("delayed")).toBeTruthy()
})
