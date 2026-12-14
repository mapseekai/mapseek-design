// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react"
import type { StyleSpecification } from "maplibre-gl"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { DesignEditor } from "./DesignEditor"

const { preview, listeners } = vi.hoisted(() => {
  type Listener = (event?: unknown) => void
  const listeners = new Map<string, Set<Listener>>()
  return {
    listeners,
    preview: {
      addControl: vi.fn(),
      loaded: vi.fn(),
      on: vi.fn((event: string, listener: Listener) => {
        const list = listeners.get(event) ?? new Set()
        list.add(listener)
        listeners.set(event, list)
      }),
      off: vi.fn((event: string, listener: Listener) => listeners.get(event)?.delete(listener)),
      remove: vi.fn(),
      setStyle: vi.fn(),
      triggerRepaint: vi.fn(),
    },
  }
})

vi.mock("maplibre-gl", () => ({
  Map: class {
    constructor() {
      return preview
    }
  },
  NavigationControl: class {},
}))

const first: StyleSpecification = { version: 8, sources: {}, layers: [] }
const second: StyleSpecification = {
  ...first,
  layers: [{ id: "background", type: "background" }],
}

function emit(event: string, payload?: unknown) {
  act(() => {
    for (const listener of listeners.get(event) ?? []) listener(payload)
  })
}

beforeEach(() => {
  listeners.clear()
  vi.clearAllMocks()
  preview.loaded.mockReturnValue(true)
})
afterEach(cleanup)

it("waits for the current style after successive changes, including returning to an earlier style", () => {
  const onStyleChange = vi.fn()
  const view = render(<DesignEditor style={first} onStyleChange={onStyleChange} />)
  expect(screen.getByRole("status").textContent).toContain("正在加载")
  const oldIdle = [...(listeners.get("idle") ?? [])]
  emit("load")
  emit("idle")
  expect(screen.getByRole("status").textContent).toContain("已加载")

  preview.loaded.mockReturnValue(false)
  view.rerender(<DesignEditor style={second} onStyleChange={onStyleChange} />)
  expect(screen.getByRole("status").textContent).toContain("正在加载")
  emit("idle")
  expect(screen.getByRole("status").textContent).toContain("正在加载")

  view.rerender(<DesignEditor style={first} onStyleChange={onStyleChange} />)
  preview.loaded.mockReturnValue(true)
  act(() => oldIdle.forEach((listener) => listener()))
  expect(screen.getByRole("status").textContent).toContain("正在加载")
  emit("idle")
  expect(screen.getByRole("status").textContent).toContain("已加载")
  expect(preview.setStyle.mock.calls.map(([style]) => style)).toEqual([first, second, first])
})

it("keeps a style error visible through idle and accepts a subsequent valid style", () => {
  const onStyleChange = vi.fn()
  const view = render(<DesignEditor style={first} onStyleChange={onStyleChange} />)
  emit("error", { error: new Error("Invalid style") })
  emit("idle")
  expect(screen.getByRole("alert").textContent).toBe("Invalid style")

  const oldErrors = [...(listeners.get("error") ?? [])]
  view.rerender(<DesignEditor style={second} onStyleChange={onStyleChange} />)
  act(() => oldErrors.forEach((listener) => listener({ error: new Error("Old error") })))
  expect(screen.getByRole("status").textContent).toContain("正在加载")
  emit("idle")
  expect(screen.getByRole("status").textContent).toContain("已加载")

  view.unmount()
  expect(listeners.get("error")?.size).toBe(0)
  expect(listeners.get("idle")?.size).toBe(0)
  expect(preview.remove).toHaveBeenCalledOnce()
})
