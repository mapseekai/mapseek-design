// @vitest-environment jsdom
import type { Map as MapLibreMap } from "maplibre-gl"
import { beforeEach, expect, it, vi } from "vitest"
import { captureMap, exportMapPng } from "./export-style"

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:png")
  URL.revokeObjectURL = vi.fn()
})

it("captures and downloads the rendered map canvas as a PNG", async () => {
  const listeners = new Map<string, () => void>()
  const blob = new Blob(["png"], { type: "image/png" })
  const map = {
    once: (event: string, listener: () => void) => listeners.set(event, listener),
    off: (event: string) => listeners.delete(event),
    triggerRepaint: vi.fn(),
    getCanvas: () => ({ toBlob: (cb: (value: Blob | null) => void) => cb(blob) }),
  } as unknown as MapLibreMap

  const downloads: string[] = []
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download)
  })
  try {
    const task = exportMapPng(map, "城市 底图")
    expect(map.triggerRepaint).toHaveBeenCalledOnce()
    listeners.get("render")?.()
    await task
    expect(downloads).toEqual(["城市_底图.png"])
  } finally {
    click.mockRestore()
  }
})

it("rejects capture when the map is removed before rendering", async () => {
  const listeners = new Map<string, () => void>()
  const map = {
    once: (event: string, listener: () => void) => listeners.set(event, listener),
    off: (event: string) => listeners.delete(event),
    triggerRepaint: vi.fn(),
  } as unknown as MapLibreMap

  const task = captureMap(map)
  listeners.get("remove")?.()
  await expect(task).rejects.toThrow("Map was removed")
  expect(listeners.has("render")).toBe(false)
})
