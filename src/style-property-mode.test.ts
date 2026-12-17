import { createPropertyExpression } from "@maplibre/maplibre-gl-style-spec"
import type { StyleFieldSpec } from "./style-spec-types.js"
import { describe, expect, it } from "vitest"
import latest from "./style-spec.js"
import { validateSpecValue } from "./spec-validation.js"
import {
  collapseToFixedValue,
  createDefaultModelForMode,
  getSupportedStyleModes,
  parsePropertyStyle,
  serializePropertyStyle,
  type PropertyStyleModel,
} from "./style-property-mode.js"

const allLayerProperties = Object.entries(latest).flatMap(([group, values]) =>
  /^(layout|paint)_/.test(group)
    ? Object.entries(values as Record<string, StyleFieldSpec>).map(([key, spec]) => ({
        group,
        fieldType: group.split("_")[0],
        key,
        spec,
      }))
    : [],
)

describe("style-property-mode", () => {
  it("covers all 158 MapLibre layer properties across every supported dynamic mode without spec errors", () => {
    expect(allLayerProperties).toHaveLength(158)

    for (const { key, fieldType, spec } of allLayerProperties) {
      const supported = getSupportedStyleModes(spec, key)
      const modesToCheck = [
        ...(supported.zoom ? (["zoom"] as const) : []),
        ...(supported.property ? (["property"] as const) : []),
        ...(supported.zoomProperty ? (["zoom_property"] as const) : []),
        ...(supported.lineGradient ? (["line_gradient"] as const) : []),
        ...(supported.expression ? (["expression"] as const) : []),
      ]

      for (const mode of modesToCheck) {
        const model = createDefaultModelForMode(mode, undefined, spec, {
          fieldName: key,
          defaultProperty: "class",
          sampleValues: ["primary", "secondary"],
        })
        const serialized = serializePropertyStyle(model, spec)
        const errors = validateSpecValue(serialized, spec, key, fieldType)
        expect(errors, `${key} in mode ${mode}: ${JSON.stringify(serialized)}`).toEqual([])
      }
    }
  })

  it("parses and round-trips zoom interpolation with exponential curve and RGB/Lab/HCL", () => {
    const spec = latest.paint_line["line-color"]
    const expr = [
      "interpolate-lab",
      ["exponential", 0.5],
      ["zoom"],
      13,
      "#92B1D3",
      15,
      "#C6D8EC",
    ]
    const parsed = parsePropertyStyle(expr, spec, "line-color")
    expect(parsed.mode).toBe("zoom")
    if (parsed.mode !== "zoom") return
    expect(parsed.method).toBe("exponential")
    expect(parsed.colorSpace).toBe("lab")
    expect(parsed.base).toBe(0.5)
    expect(parsed.stops).toEqual([
      { zoom: 13, value: "#92B1D3" },
      { zoom: 15, value: "#C6D8EC" },
    ])
    expect(serializePropertyStyle(parsed, spec)).toEqual(expr)
  })

  it("wraps and unwraps array literals cleanly for line-dasharray", () => {
    const spec = latest.paint_line["line-dasharray"]
    const supported = getSupportedStyleModes(spec, "line-dasharray")
    expect(supported.zoom).toBe(true)
    expect(supported.property).toBe(true)
    expect(supported.zoomProperty).toBe(true)
    expect(supported.interpolated).toBe(false)

    const zoomModel: PropertyStyleModel = {
      mode: "zoom",
      method: "step",
      colorSpace: "rgb",
      base: 1,
      bezier: [0, 0, 1, 1],
      defaultValue: [2, 2],
      stops: [
        { zoom: 8, value: [4, 2] },
        { zoom: 14, value: [8, 4] },
      ],
    }
    const serialized = serializePropertyStyle(zoomModel, spec)
    expect(serialized).toEqual([
      "step",
      ["zoom"],
      ["literal", [2, 2]],
      8,
      ["literal", [4, 2]],
      14,
      ["literal", [8, 4]],
    ])
    expect(validateSpecValue(serialized, spec, "line-dasharray", "paint")).toEqual([])

    const reparsed = parsePropertyStyle(serialized, spec, "line-dasharray")
    expect(reparsed).toEqual(zoomModel)
  })

  it("compiles zoom_property matrix into valid outer zoom + inner match and round-trips", () => {
    const spec = latest.paint_line["line-width"]
    const matrixModel: PropertyStyleModel = {
      mode: "zoom_property",
      variant: "matrix",
      zoomMethod: "exponential",
      zoomBase: 1.5,
      colorSpace: "rgb",
      property: "class",
      propertyMethod: "linear",
      propertyBase: 1,
      zoomLevels: [6, 12, 16],
      propertyStops: [],
      gridValues: [],
      matrixRows: [
        { keys: ["motorway"], values: [2, 6, 14] },
        { keys: ["primary", "trunk"], values: [1, 4, 10] },
      ],
      matrixFallback: [0.5, 1.5, 4],
      perZoomStops: [],
    }
    const serialized = serializePropertyStyle(matrixModel, spec)
    expect(serialized).toEqual([
      "interpolate",
      ["exponential", 1.5],
      ["zoom"],
      6,
      ["match", ["get", "class"], "motorway", 2, ["primary", "trunk"], 1, 0.5],
      12,
      ["match", ["get", "class"], "motorway", 6, ["primary", "trunk"], 4, 1.5],
      16,
      ["match", ["get", "class"], "motorway", 14, ["primary", "trunk"], 10, 4],
    ])
    expect(validateSpecValue(serialized, spec, "line-width", "paint")).toEqual([])

    const reparsed = parsePropertyStyle(serialized, spec, "line-width")
    expect(reparsed.mode).toBe("zoom_property")
    if (reparsed.mode !== "zoom_property") return
    expect(reparsed.variant).toBe("matrix")
    expect(reparsed.zoomMethod).toBe("exponential")
    expect(reparsed.zoomBase).toBe(1.5)
    expect(reparsed.property).toBe("class")
    expect(reparsed.zoomLevels).toEqual([6, 12, 16])
    expect(reparsed.matrixRows).toEqual(matrixModel.matrixRows)
    expect(reparsed.matrixFallback).toEqual(matrixModel.matrixFallback)
  })

  it("preserves heterogeneous nested zoom+case expressions like waterway line-width in per_zoom mode", () => {
    const spec = latest.paint_line["line-width"]
    const waterwayWidth = [
      "interpolate",
      ["exponential", 2],
      ["zoom"],
      3,
      0.5,
      16,
      ["case", ["in", ["get", "class"], ["literal", ["river", "canal"]]], 10, 1],
    ]
    const parsed = parsePropertyStyle(waterwayWidth, spec, "line-width")
    expect(parsed.mode).toBe("zoom_property")
    if (parsed.mode !== "zoom_property") return
    expect(parsed.variant).toBe("per_zoom")
    expect(parsed.zoomMethod).toBe("exponential")
    expect(parsed.zoomBase).toBe(2)
    expect(parsed.perZoomStops).toHaveLength(2)
    expect(serializePropertyStyle(parsed, spec)).toEqual(waterwayWidth)
  })

  it("parses case, match, interpolate, step, identity property expressions and line-gradient", () => {
    const opacitySpec = latest.paint_line["line-opacity"]
    const caseExpr = ["case", ["==", ["get", "brunnel"], "tunnel"], 0.3, 1]
    const parsedCase = parsePropertyStyle(caseExpr, opacitySpec, "line-opacity")
    expect(parsedCase.mode).toBe("property")
    if (parsedCase.mode === "property") {
      expect(parsedCase.strategy).toBe("case")
      expect(parsedCase.property).toBe("brunnel")
      expect(serializePropertyStyle(parsedCase, opacitySpec)).toEqual(caseExpr)
    }

    const widthSpec = latest.paint_line["line-width"]
    const identityExpr = ["coalesce", ["get", "width"], 2]
    const parsedId = parsePropertyStyle(identityExpr, widthSpec, "line-width")
    expect(parsedId.mode).toBe("property")
    if (parsedId.mode === "property") {
      expect(parsedId.strategy).toBe("identity")
      expect(parsedId.property).toBe("width")
      expect(parsedId.defaultValue).toBe(2)
      expect(serializePropertyStyle(parsedId, widthSpec)).toEqual(identityExpr)
    }

    const gradSpec = latest.paint_line["line-gradient"]
    const gradExpr = ["interpolate", ["linear"], ["line-progress"], 0, "#2563eb", 1, "#16a34a"]
    const parsedGrad = parsePropertyStyle(gradExpr, gradSpec, "line-gradient")
    expect(parsedGrad.mode).toBe("line_gradient")
    expect(serializePropertyStyle(parsedGrad, gradSpec)).toEqual(gradExpr)
  })

  it("upgrades legacy Mapbox style functions seamlessly and protects token literals", () => {
    const colorSpec = latest.paint_fill["fill-color"]
    const legacyLabZoom = {
      type: "exponential",
      colorSpace: "lab",
      stops: [
        [0, "#ff0000"],
        [10, "#0000ff"],
      ],
    }
    const parsed = parsePropertyStyle(legacyLabZoom, colorSpec, "fill-color")
    expect(parsed.mode).toBe("zoom")
    if (parsed.mode === "zoom") {
      expect(parsed.colorSpace).toBe("lab")
      expect(parsed.stops).toHaveLength(2)
    }

    const textSpec = latest.layout_symbol["text-field"]
    const tokenLiteral = ["literal", "Road {name}"]
    expect(parsePropertyStyle(tokenLiteral, textSpec, "text-field")).toEqual({
      mode: "expression",
      raw: tokenLiteral,
    })

    const legacyIdentity = { type: "identity", property: "x", default: 19 }
    const widthSpec = latest.paint_line["line-width"]
    const parsedIdentity = parsePropertyStyle(legacyIdentity, widthSpec, "line-width")
    expect(parsedIdentity.mode).toBe("property")
    if (parsedIdentity.mode === "property") {
      expect(parsedIdentity.strategy).toBe("identity")
      expect(parsedIdentity.property).toBe("x")
      expect(parsedIdentity.defaultValue).toBe(19)
    }
  })

  it("compiles and round-trips 2D numeric_grid zoom_property expressions for color and width", () => {
    const colorSpec = latest.paint_line["line-color"]
    const colorGrid = createDefaultModelForMode("zoom_property", "#000000", colorSpec, {
      fieldName: "line-color",
      defaultProperty: "flow_rate",
      defaultPropertyType: "number",
      preferNumericGrid: true,
    })
    expect(colorGrid.mode).toBe("zoom_property")
    if (colorGrid.mode !== "zoom_property") return
    expect(colorGrid.variant).toBe("numeric_grid")

    const serializedColor = serializePropertyStyle(colorGrid, colorSpec)
    expect(validateSpecValue(serializedColor, colorSpec, "line-color", "paint")).toEqual([])
    const reparsedColor = parsePropertyStyle(serializedColor, colorSpec, "line-color")
    expect(reparsedColor.mode).toBe("zoom_property")
    if (reparsedColor.mode === "zoom_property") {
      expect(reparsedColor.variant).toBe("numeric_grid")
      expect(reparsedColor.property).toBe("flow_rate")
      expect(reparsedColor.zoomLevels).toEqual([0, 11, 22])
      expect(reparsedColor.propertyStops).toEqual([0, 50, 100])
      expect(reparsedColor.gridValues).toHaveLength(3)
    }

    const widthSpec = latest.paint_line["line-width"]
    const widthGrid: PropertyStyleModel = {
      mode: "zoom_property",
      variant: "numeric_grid",
      zoomMethod: "linear",
      zoomBase: 1,
      colorSpace: "rgb",
      property: "flow_rate",
      propertyMethod: "exponential",
      propertyBase: 1.5,
      zoomLevels: [4, 16],
      propertyStops: [0, 100],
      gridValues: [
        [1, 4],
        [3, 12],
      ],
      matrixRows: [],
      matrixFallback: [],
      perZoomStops: [],
    }
    const serializedWidth = serializePropertyStyle(widthGrid, widthSpec)
    expect(validateSpecValue(serializedWidth, widthSpec, "line-width", "paint")).toEqual([])
    const reparsedWidth = parsePropertyStyle(serializedWidth, widthSpec, "line-width")
    expect(reparsedWidth.mode).toBe("zoom_property")
    if (reparsedWidth.mode === "zoom_property") {
      expect(reparsedWidth.variant).toBe("numeric_grid")
      expect(reparsedWidth.propertyMethod).toBe("exponential")
      expect(reparsedWidth.propertyBase).toBe(1.5)
      expect(reparsedWidth.gridValues).toEqual([
        [1, 4],
        [3, 12],
      ])
    }
  })

  it("collapses zoom expressions at the active map zoom when returning to fixed value", () => {
    const widthSpec = latest.paint_line["line-width"]
    const expr = ["interpolate", ["linear"], ["zoom"], 6, 2, 14, 10]
    expect(collapseToFixedValue(expr, widthSpec, 10)).toBe(6)
    expect(collapseToFixedValue(expr, widthSpec, 6)).toBe(2)
  })
})

describe("visual line-width edits", () => {
  const spec = latest.paint_line["line-width"]
  function evaluate(value: unknown, zoom: number, w: unknown) {
    const compiled = createPropertyExpression(
      value, "line-width", spec as Parameters<typeof createPropertyExpression>[2],
    )
    if (compiled.result === "error") throw new Error(JSON.stringify(compiled.value))
    return compiled.value.evaluate({ zoom }, { type: "LineString", properties: { w } })
  }

  it("keeps type assertions with and without fallback values", () => {
    for (const expr of [["number", ["get", "w"]], ["number", ["get", "w"], 5]]) {
      const saved = serializePropertyStyle(parsePropertyStyle(expr, spec), spec)
      expect(saved).toEqual(expr)
      if (expr.length === 3) {
        for (const w of ["bad", null, 0, 7]) {
          expect(evaluate(saved, 0, w)).toBe(evaluate(expr, 0, w))
        }
      }
    }
  })

  it("keeps distinct exponential bases in per-zoom rows", () => {
    const row = (base: number) => ["interpolate", ["exponential", base], ["get", "w"], 0, 2, 10, 12]
    const expr = ["interpolate", ["linear"], ["zoom"], 0, row(1), 10, row(2)]
    const model = parsePropertyStyle(expr, spec)
    expect(model).toMatchObject({ mode: "zoom_property", variant: "per_zoom" })
    const saved = serializePropertyStyle(model, spec)
    for (const zoom of [0, 5, 10]) {
      expect(evaluate(saved, zoom, 5)).toBeCloseTo(evaluate(expr, zoom, 5))
    }
  })
})
