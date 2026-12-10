// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { featureScopeAvailable, generatedSourceIds } from "./map-design-picking"

describe("map-design", () => {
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
