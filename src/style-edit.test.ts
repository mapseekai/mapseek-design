import type { LineLayerSpecification } from "@maplibre/maplibre-gl-style-spec"
import { describe, expect, it } from "vitest"
import { buildMapStyleEditPatch, type MapStyleEditInput } from "./style-edit"

describe("map-design", () => {
  const input: MapStyleEditInput = {
    expectedRevision: 1,
    target: {
      layerId: "roads",
      sourceId: "data",
      featureId: 1,
      properties: {
        class: "primary",
      },
      anchor: [0, 0],
      geometryType: "LineString",
    },
    scope: "feature",
    changes: {
      "line-width": 8,
    },
  }
  const layer: LineLayerSpecification = {
    id: "roads",
    type: "line",
    source: "data",
    paint: {
      "line-color": "#777777",
      "line-width": ["interpolate", ["linear"], ["zoom"], 0, 1, 15, 5],
    },
  }
  it("keeps camera expressions at the top level and preserves untouched features", () => {
    const patch = buildMapStyleEditPatch(layer, input)
    expect(patch.paint["line-width"]).toEqual([
      "interpolate",
      ["linear"],
      ["zoom"],
      0,
      ["case", ["==", ["id"], 1], 8, 1],
      15,
      ["case", ["==", ["id"], 1], 8, 5],
    ])
    expect(layer.paint?.["line-width"]).toEqual(["interpolate", ["linear"], ["zoom"], 0, 1, 15, 5])
  })
  it("requires a real matching property and rejects unsupported feature-scoped properties", () => {
    const patch = buildMapStyleEditPatch(layer, {
      ...input,
      scope: "similar",
      match: {
        property: "class",
        value: "primary",
      },
      changes: {
        "line-color": "#ff0000",
      },
    })
    expect(patch.paint["line-color"]).toEqual([
      "case",
      ["all", ["has", "class"], ["==", ["get", "class"], "primary"]],
      "#ff0000",
      "#777777",
    ])
    expect(() =>
      buildMapStyleEditPatch(layer, {
        ...input,
        scope: "similar",
        match: {
          property: "class",
          value: "wrong",
        },
      }),
    ).toThrow()
    expect(() =>
      buildMapStyleEditPatch(layer, {
        ...input,
        changes: {
          visibility: "none",
        },
      }),
    ).toThrow()
    expect(() =>
      buildMapStyleEditPatch(layer, {
        ...input,
        changes: {
          "line-width": -1,
        },
      }),
    ).toThrow()
  })
})
