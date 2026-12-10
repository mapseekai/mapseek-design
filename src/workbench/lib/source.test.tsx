// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { deleteSource } from "./source"

describe("source-regressions", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  it("blocks source deletion while layers or terrain reference it", () => {
    const style = {
      id: "s",
      version: 8 as const,
      sources: {
        dem: {
          type: "raster-dem" as const,
        },
      },
      layers: [],
      terrain: {
        source: "dem",
      },
    }
    expect(() => deleteSource(style, "dem")).toThrow("terrain")
    expect(
      deleteSource(
        {
          ...style,
          terrain: undefined,
        },
        "dem",
      ).sources,
    ).toEqual({})
  })
})
