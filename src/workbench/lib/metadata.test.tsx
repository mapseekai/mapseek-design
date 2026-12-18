// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { downloadGlyphsMetadata, downloadSpriteMetadata } from "./metadata"

describe("source-regressions", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  it("loads sprite metadata with namespace and query preservation", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          pin: {},
        }),
      ),
    )
    fetch.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            pin: {},
          }),
        ),
    )
    expect(
      await downloadSpriteMetadata([
        {
          id: "default",
          url: "https://example.test/sprite?key=x",
        },
        {
          id: "extra",
          url: "https://example.test/more",
        },
      ]),
    ).toEqual(["pin", "extra:pin"])
    expect(fetch.mock.calls[0][0]).toBe("https://example.test/sprite.json?key=x")
  })
})


it("loads a direct font JSON URL and skips unsupported glyph templates", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response('["Regular"]'))
  try {
    const url = "https://example.test/fonts.json?key=x"
    expect(await downloadGlyphsMetadata(url)).toEqual(["Regular"])
    expect(await downloadGlyphsMetadata("https://example.test/{fontstack}/other.pbf")).toEqual([])
    expect(fetch).toHaveBeenCalledOnce()
    expect(fetch.mock.calls[0][0]).toBe(url)
  } finally {
    fetch.mockRestore()
  }
})
