// @vitest-environment jsdom

import { cleanup } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { acceptsSource, needsSourceLayer } from "./source-compatibility"
import { useEditorUiStore } from "./store/editor-ui-store"

vi.mock("../i18n", () => ({
  default: {
    t: (key: string) => key,
  },
}))
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      dir: () => "ltr",
    },
  }),
  Trans: ({ children }: any) => children,
  withTranslation: () => (C: any) => (props: any) => <C {...props} t={(key: string) => key} />,
}))
describe("source-compatibility", () => {
  describe("spec-alignment", () => {
    afterEach(() => {
      cleanup()
      useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
    })
    it("restricts layer conversion by source and observed geometry and preserves data configuration", async () => {
      const { compatibleLayerTypes } = await import("./source-compatibility")
      const { changeType } = await import("./layer")
      const fill: any = {
        id: "area",
        type: "fill",
        source: "v",
        "source-layer": "areas",
        filter: ["==", "name", "city"],
        minzoom: 2,
        maxzoom: 18,
        paint: {
          "fill-color": "#ff0000",
        },
        layout: {
          visibility: "none",
        },
      }
      expect(
        compatibleLayerTypes(
          fill,
          {
            type: "vector",
          },
          ["Polygon"],
        ),
      ).toEqual(["fill", "fill-extrusion", "line", "symbol"])
      expect(
        compatibleLayerTypes(
          {
            ...fill,
            type: "line",
          },
          {
            type: "vector",
          },
          ["LineString"],
        ),
      ).toEqual(["line", "symbol"])
      expect(
        compatibleLayerTypes(
          {
            ...fill,
            type: "circle",
          },
          {
            type: "geojson",
            data: {
              type: "Point",
              coordinates: [0, 0],
            },
          },
        ),
      ).toEqual(["circle", "heatmap", "symbol"])
      expect(
        compatibleLayerTypes(
          {
            ...fill,
            type: "hillshade",
          },
          {
            type: "raster-dem",
            tiles: [],
          },
        ),
      ).toEqual(["hillshade", "color-relief"])
      expect(compatibleLayerTypes(fill)).toEqual(["fill"])
      const changed = changeType(fill, "line")
      expect(changed).toMatchObject({
        ...fill,
        type: "line",
        paint: {},
      })
      expect(changed.paint).not.toHaveProperty("fill-color")
      expect(fill.paint["fill-color"]).toBe("#ff0000")
    })
  })
})
describe("source-regressions", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  it("accepts heatmap vector layers and raster images/videos", () => {
    expect(
      acceptsSource("heatmap", {
        type: "vector",
      }),
    ).toBe(true)
    expect(
      needsSourceLayer({
        type: "vector",
      }),
    ).toBe(true)
    expect(
      needsSourceLayer({
        type: "geojson",
        data: "x",
      }),
    ).toBe(false)
    for (const type of ["image", "video", "raster"])
      expect(
        acceptsSource("raster", {
          type,
        } as any),
      ).toBe(true)
    expect(
      acceptsSource("fill", {
        type: "raster",
      }),
    ).toBe(false)
    expect(
      acceptsSource("hillshade", {
        type: "raster-dem",
      }),
    ).toBe(true)
  })
})
