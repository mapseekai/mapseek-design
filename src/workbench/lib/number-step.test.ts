import { latest } from "@maplibre/maplibre-gl-style-spec"
import { describe, expect, it } from "vitest"
import type { StyleFieldSpec } from "../../style-spec-types"
import { getNumberStep, getNumberUnit } from "./number-step"

describe("getNumberStep", () => {
  it("uses 0.05 for normalized [0, 1] and [-1, 1] ratio fields", () => {
    expect(getNumberStep(latest.paint_fill["fill-opacity"] as StyleFieldSpec, "fill-opacity")).toBe(0.05)
    expect(getNumberStep(latest.paint_symbol["text-opacity"] as StyleFieldSpec, "text-opacity")).toBe(0.05)
    expect(getNumberStep(latest.paint_raster["raster-contrast"] as StyleFieldSpec, "raster-contrast")).toBe(0.05)
  })

  it("uses fine steps for stroke, halo, blur, and em spacing fields", () => {
    expect(getNumberStep(latest.paint_line["line-width"] as StyleFieldSpec, "line-width")).toBe(0.5)
    expect(getNumberStep(latest.paint_symbol["text-halo-width"] as StyleFieldSpec, "text-halo-width")).toBe(0.5)
    expect(getNumberStep(latest.layout_symbol["text-letter-spacing"] as StyleFieldSpec, "text-letter-spacing")).toBe(0.05)
    expect(getNumberStep(latest.layout_symbol["icon-size"] as StyleFieldSpec, "icon-size")).toBe(0.1)
  })

  it("uses integer or coarse steps for sizes, spacing, degrees, and milliseconds", () => {
    expect(getNumberStep(latest.layout_symbol["text-size"] as StyleFieldSpec, "text-size")).toBe(1)
    expect(getNumberStep(latest.layout_symbol["symbol-spacing"] as StyleFieldSpec, "symbol-spacing")).toBe(10)
    expect(getNumberStep(latest.transition.duration as StyleFieldSpec, "duration")).toBe(50)
    expect(getNumberStep(latest.$root.bearing as StyleFieldSpec, "bearing")).toBe(1)
    expect(getNumberStep(latest.$root.zoom as StyleFieldSpec, "zoom")).toBe(0.5)
  })

  it("maps style-spec units to compact display suffixes", () => {
    expect(getNumberUnit({ units: "pixels" })).toBe("px")
    expect(getNumberUnit({ units: "degrees" })).toBe("°")
    expect(getNumberUnit({ units: "milliseconds" })).toBe("ms")
    expect(getNumberUnit({ units: "meters" })).toBe("m")
    expect(getNumberUnit({ units: "ems" })).toBe("em")
    expect(getNumberUnit({})).toBeUndefined()
  })
})
