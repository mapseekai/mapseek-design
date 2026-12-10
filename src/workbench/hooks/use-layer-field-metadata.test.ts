// @vitest-environment jsdom
import { renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { extractLayerFieldMetadata, useLayerFieldMetadata } from "./use-layer-field-metadata"

describe("use-layer-field-metadata", () => {
  afterEach(() => {
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })

  it("merges source fields and inspected vector layer sample values with inferred types", () => {
    const fields = extractLayerFieldMetadata(
      { id: "road", type: "line", source: "om", "source-layer": "transportation" },
      { type: "vector", fields: { transportation: ["name", "class"] } },
      {
        class: { motorway: {}, primary: {} },
        lanes: { "2": {}, "4": {} },
        oneway: { true: {}, false: {} },
      },
    )

    expect(fields).toEqual([
      { name: "class", sampleValues: ["motorway", "primary"], inferredType: "string" },
      { name: "lanes", sampleValues: [2, 4], inferredType: "number" },
      { name: "name", sampleValues: [], inferredType: "unknown" },
      { name: "oneway", sampleValues: [true, false], inferredType: "boolean" },
    ])
  })

  it("extracts properties and sample values from inline GeoJSON sources via hook", () => {
    useEditorUiStore.setState({
      sources: {
        geo: {
          type: "geojson",
          layers: [],
          data: {
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] },
                properties: { kind: "river", width: 8 },
              },
              {
                type: "Feature",
                geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] },
                properties: { kind: "canal", width: 4 },
              },
            ],
          },
        } as any,
      },
    })

    const { result } = renderHook(() =>
      useLayerFieldMetadata({ id: "geo-line", type: "line", source: "geo" }),
    )

    expect(result.current).toEqual([
      { name: "kind", sampleValues: ["river", "canal"], inferredType: "string" },
      { name: "width", sampleValues: [8, 4], inferredType: "number" },
    ])
  })
})
