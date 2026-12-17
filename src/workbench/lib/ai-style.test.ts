import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { buildMapStyleEditPatch } from "../../index"
import { describe, it, expect } from "vitest"
import { applyAIStyle, searchAILayers, boundedAIResult } from "./ai-style"
import type { StyleSpecificationWithId } from "./definitions"

const style: StyleSpecificationWithId = {
  id: "map-one",
  version: 8,
  name: "Test map",
  metadata: { secret: "private" },
  sources: {
    roads: {
      type: "vector",
      url: "https://tiles.test/tiles?key=secret",
      attribution: "Source attribution",
    },
  },
  layers: [
    {
      id: "road",
      type: "line",
      source: "roads",
      "source-layer": "transportation",
      paint: {
        "line-color": "#333333",
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 1, 15, 8],
      },
    },
  ],
}
describe("AI style transactions shared with the manual editor", () => {
  it("changes targeted values, preserves expressions/metadata/attribution and leaves the original untouched", () => {
    const result = applyAIStyle(style, {
      operations: [
        { op: "setLayerProperties", layerId: "road", paint: { "line-color": "#ff0000" } },
      ],
    })
    expect(result.changedLayers).toEqual(["road"])
    expect(result.style.layers[0].paint).toEqual({
      ...style.layers[0].paint,
      "line-color": "#ff0000",
    })
    expect(result.style.sources).toEqual(style.sources)
    expect(result.style.metadata).toEqual(style.metadata)
    expect(result.style.id).toBe(style.id)
    expect(style.layers[0].paint).toMatchObject({ "line-color": "#333333" })
    expect(
      applyAIStyle(result.style, {
        operations: [
          { op: "setLayerProperties", layerId: "road", paint: { "line-color": "#ff0000" } },
        ],
      }).changed,
    ).toBe(false)
  })
  it("applies a feature-scoped Design patch without mutating the original style", () => {
    const originalStyle = structuredClone(style)
    const layer = style.layers[0]
    const patch = buildMapStyleEditPatch(layer, {
      expectedRevision: 1,
      target: {
        layerId: layer.id,
        sourceId: "roads",
        sourceLayer: "transportation",
        featureId: 1,
        properties: {},
        anchor: [0, 0],
        geometryType: "LineString",
      },
      scope: "feature",
      changes: { "line-width": 8 },
    })
    const result = applyAIStyle(style, {
      operations: [{ op: "setLayerProperties", layerId: layer.id, ...patch }],
    })
    expect(result.changedLayers).toEqual([layer.id])
    expect(result.style.layers[0].paint).toMatchObject(patch.paint)
    expect(validateStyleMin(result.style)).toHaveLength(0)
    expect(style).toEqual(originalStyle)
  })
  it.each(["feature", "similar", "layer"] as const)(
    "applies a %s dash pattern over legacy zoom stops",
    (scope) => {
      const input: StyleSpecificationWithId = {
        ...style,
        layers: [
          {
            id: "boundary_country",
            type: "line",
            source: "roads",
            "source-layer": "boundary",
            // Imported legacy stop functions are supported at runtime by convertFunction.
            // @ts-expect-error Modern style types only describe arrays and expressions.
            paint: { "line-dasharray": { stops: [[3, [10, 1, 3, 1]]] } },
          },
        ],
      }
      const original = structuredClone(input)
      const layer = input.layers[0]
      const patch = buildMapStyleEditPatch(layer, {
        expectedRevision: 1,
        target: {
          layerId: layer.id,
          sourceId: "roads",
          sourceLayer: "boundary",
          featureId: 282943290,
          properties: { admin_level: 2 },
          anchor: [70.20091, 38.05103],
          geometryType: "LineString",
        },
        scope,
        match: scope === "similar" ? { property: "admin_level", value: 2 } : undefined,
        changes: { "line-dasharray": [1, 2] },
      })
      const result = applyAIStyle(input, {
        operations: [{ op: "setLayerProperties", layerId: layer.id, ...patch }],
      })
      expect(result.changedLayers).toEqual([layer.id])
      expect(result.style.layers[0].paint).toMatchObject(patch.paint)
      expect(validateStyleMin(result.style)).toHaveLength(0)
      expect(input).toEqual(original)
    },
  )
  it("rejects the whole batch on invalid values and blocks source/URL changes", () => {
    expect(() =>
      applyAIStyle(style, {
        validate: false,
        operations: [
          { op: "setLayerProperties", layerId: "road", paint: { "line-color": "#ff0000" } },
          { op: "setLayerProperties", layerId: "road", paint: { "line-opacity": 2 } },
        ],
      }),
    ).toThrow()
    expect(style.layers[0].paint).toMatchObject({ "line-color": "#333333" })
    expect(() =>
      applyAIStyle(style, {
        operations: [
          {
            op: "setStyleRootProperties",
            properties: { glyphs: "https://bad.test/{fontstack}/{range}.pbf" },
          },
        ],
      }),
    ).toThrow("AI_PROTECTED_PROPERTY")
    expect(() =>
      applyAIStyle(style, {
        operations: [
          {
            op: "addSource",
            sourceId: "evil",
            source: { type: "raster", tiles: ["https://bad.test"] },
          },
        ],
      }),
    ).toThrow("AI_UNSUPPORTED_OPERATION")
  })
  it("pages actual styling data without exposing credentials or inline feature contents", () => {
    const result = searchAILayers(style, { query: "TRANSPORT", limit: 1 })
    expect(result.layers[0].id).toBe("road")
    expect(result.layers[0].paint).toEqual(style.layers[0].paint)
    expect(boundedAIResult(result)).not.toContain("secret")
    expect(() => searchAILayers(style, { limit: 999 })).toThrow("AI_INVALID_INPUT")
    expect(() => boundedAIResult("x".repeat(25000))).toThrow("AI_RESULT_TOO_LARGE")
  })
})
