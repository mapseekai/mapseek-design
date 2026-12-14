// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import type { LayerSpecification, SourceSpecification } from "maplibre-gl"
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
        } as unknown as SourceSpecification & { layers: string[] },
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

  it("shares inline field extraction between consumers and skips paint-only changes", () => {
    let propertyReads = 0
    const makeSource = (name: string) => ({
      type: "geojson" as const,
      layers: [],
      data: {
        type: "FeatureCollection" as const,
        features: Array.from({ length: 100 }, (_, value) => ({
          type: "Feature" as const,
          geometry: { type: "Point" as const, coordinates: [0, 0] },
          get properties() {
            propertyReads++
            return value < 99 ? { [name]: value } : { [name]: value, late: true }
          },
        })),
      },
    })
    useEditorUiStore.setState({ sources: { geo: makeSource("rank") } })
    const layer: LayerSpecification = {
      id: "area", type: "circle", source: "geo", paint: { "circle-color": "blue" },
    }
    const { result, rerender } = renderHook(
      (current: LayerSpecification) => [useLayerFieldMetadata(current), useLayerFieldMetadata(current)],
      { initialProps: layer },
    )
    expect(propertyReads).toBe(100)
    expect(result.current[0].map(({ name }) => name)).toEqual(["late", "rank"])
    expect(result.current[0][1].sampleValues).toHaveLength(24)
    rerender({ ...layer, paint: { "circle-color": "red" } })
    expect(propertyReads).toBe(100)

    act(() => useEditorUiStore.setState({ sources: { geo: makeSource("height") } }))
    expect(propertyReads).toBe(200)
    expect(result.current[1].map(({ name }) => name)).toEqual(["height", "late"])
  })
})
