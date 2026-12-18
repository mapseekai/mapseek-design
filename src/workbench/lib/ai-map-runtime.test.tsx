// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"
import { captureMap, moveMap, queryMap, readMapImage } from "./ai-map-runtime"

describe("map-design", () => {
  it("validates camera input before touching the map", () => {
    const map = {
      jumpTo: vi.fn(),
    } as never
    expect(() =>
      moveMap(map, {
        action: "jump",
        center: [400, 90],
      }),
    ).toThrow()
    expect(() =>
      moveMap(map, {
        action: "fetch",
        url: "https://untrusted",
      }),
    ).toThrow()
    expect(
      (
        map as {
          jumpTo: unknown
        }
      ).jumpTo,
    ).not.toHaveBeenCalled()
  })
  it("cleans up render listeners when a capture is canceled", async () => {
    const map = {
      on: vi.fn(),
      off: vi.fn(),
      triggerRepaint: vi.fn(),
    } as never
    const controller = new AbortController()
    const capture = captureMap(map, 1, controller.signal)
    controller.abort()
    await expect(capture).rejects.toThrow()
    expect(
      (
        map as {
          off: unknown
        }
      ).off,
    ).toHaveBeenCalledTimes(2)
  })
  it("adapts capability feature queries to strict MapLibre adapter inputs", () => {
    const rendered = vi.fn(() => []),
      source = vi.fn(() => [])
    const map = {
      queryRenderedFeatures: rendered,
      querySourceFeatures: source,
    } as never
    expect(
      queryMap(map, {
        target: "rendered",
        limit: 3,
      }).ok,
    ).toBe(true)
    expect(
      queryMap(map, {
        target: "source",
        sourceId: "data",
        limit: 3,
      }).ok,
    ).toBe(true)
    expect(rendered).toHaveBeenCalledOnce()
    expect(source).toHaveBeenCalledOnce()
  })
  it("accepts the advertised query maxima and rejects values above them before map access", () => {
    const rendered = vi.fn(() => []),
      source = vi.fn(() => [])
    const map = {
      queryRenderedFeatures: rendered,
      querySourceFeatures: source,
    } as never
    const args = {
      limit: 50,
      maxSerializedBytes: 20 * 1024,
    }
    expect(
      queryMap(map, {
        target: "rendered",
        ...args,
      }).ok,
    ).toBe(true)
    expect(
      queryMap(map, {
        target: "source",
        sourceId: "data",
        ...args,
      }).ok,
    ).toBe(true)
    expect(() =>
      queryMap(map, {
        target: "rendered",
        ...args,
        limit: args.limit + 1,
      }),
    ).toThrow()
    expect(() =>
      queryMap(map, {
        target: "source",
        sourceId: "data",
        ...args,
        maxSerializedBytes: args.maxSerializedBytes + 1,
      }),
    ).toThrow()
    expect(rendered).toHaveBeenCalledOnce()
    expect(source).toHaveBeenCalledOnce()
  })
})

it("closes a bitmap canceled during decoding without drawing or encoding", async () => {
  const controller = new AbortController()
  const bitmap = { width: 10, height: 10, close: vi.fn() }
  vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap))
  const draw = vi.spyOn(HTMLCanvasElement.prototype, "getContext")
  try {
    const file = new File(["png"], "map.png", { type: "image/png" })
    const pending = readMapImage(file, controller.signal)
    controller.abort()
    await expect(pending).rejects.toBe(controller.signal.reason)
    expect(draw).not.toHaveBeenCalled()
    expect(bitmap.close).toHaveBeenCalledOnce()
  } finally {
    draw.mockRestore()
    vi.unstubAllGlobals()
  }
})
