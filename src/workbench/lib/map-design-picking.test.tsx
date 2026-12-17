// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { Color } from "@maplibre/maplibre-gl-style-spec"
import { getMapStyleControls } from "../../style-edit"
import { featureScopeAvailable, featureScopeStatus, generatedSourceIds, pickedStyleValue } from "./map-design-picking"

function controlFor(type: string, property: string) {
  const control = getMapStyleControls(type).find(c => c.property === property)
  if (!control) throw new Error(`Missing ${property} control`)
  return control
}

describe("map-design", () => {
  it("checks the picked promoted ID using MapLibre's ID types", () => {
    const available = (id: number | string, ...codes: unknown[]) =>
      featureScopeAvailable({ id, source: "data" }, new Set(), {
        sources: {
          data: {
            type: "geojson", promoteId: "code",
            data: {
              type: "FeatureCollection",
              features: codes.map((code, index) => ({ id: index, properties: { code } })),
            },
          },
        },
      })
    expect(available(3, 3, 3)).toBe(false)
    expect(available("a", "a", "a")).toBe(false)
    expect(available(1, 1, true)).toBe(false)
    expect(available(0, "a", "b")).toBe(false)
    expect(available("3", 3, "3")).toBe(true)
    expect(available(0, 0, 2, 2)).toBe(true)
  })

  it("flags IDs from external data as unverified", () => {
    expect(featureScopeStatus({ id: 3, source: "data" }, new Set(), {
      sources: { data: { type: "geojson", promoteId: "code", data: "points.json" } },
    })).toBe("unverified")
  })

  it("does not treat generated or coerced GeoJSON IDs as stable", () => {
    expect(
      featureScopeAvailable(
        {
          id: 1,
          source: "data",
        },
        generatedSourceIds({
          sources: {
            data: {
              generateId: true,
            },
          },
        }),
      ),
    ).toBe(false)
    expect(
      featureScopeAvailable(
        {
          id: 0,
          source: "data",
        },
        new Set(),
        {
          sources: {
            data: {
              type: "geojson",
              data: {
                type: "FeatureCollection",
                features: [
                  {
                    id: "one",
                  },
                ],
              },
            },
          },
        },
      ),
    ).toBe(false)
  })
})


it("prefills evaluated colors, zoom widths and layout without rewriting expressions", () => {
  const color = ["match", ["get", "class"], "motorway", "#334", "#fff"]
  const layer = {
    id: "road", type: "line",
    paint: { "line-color": color, "line-width": ["interpolate", ["linear"], ["zoom"], 0, 1, 10, 6] },
    layout: { "line-cap": ["get", "cap"] },
  }
  const rendered = {
    id: "road",
    paint: { "line-color": Color.parse("#334"), "line-width": 3.5 },
    layout: { "line-cap": "round" },
  }
  const read = (key: string) =>
    pickedStyleValue(layer, rendered, controlFor("line", key))
  expect(read("line-color")).toBe("rgba(51,51,68,1)")
  expect(read("line-width")).toBe(3.5)
  expect(read("line-cap")).toBe("round")
  expect(layer.paint["line-color"]).toBe(color)
})

it("inherits the picked fill color for implicit outlines", () => {
  const control = controlFor("fill", "fill-outline-color")
  const layer = { id: "park", type: "fill", paint: { "fill-color": ["get", "color"] } }
  const rendered = { id: "park", paint: { "fill-color": "#123456" } }
  expect(pickedStyleValue(layer, rendered, control)).toBe("#123456")
})
