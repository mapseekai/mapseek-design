// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"
import FeaturePropertyPopup, { type InspectFeature } from "./MapMaplibreGlFeaturePropertyPopup"

afterEach(cleanup)

const feature = (
  id: number | undefined,
  source = "survey-a",
  sourceLayer: string | null = "roads",
) =>
  ({
    type: "Feature",
    id,
    geometry: { type: "Point", coordinates: [116.4, 39.9] },
    properties: { class: "residential" },
    source,
    layer: {
      id: `${source}-points`,
      type: "circle",
      source,
      ...(sourceLayer ? { "source-layer": sourceLayer } : {}),
    },
  }) as unknown as InspectFeature

it.each([
  [feature(21), feature(22)],
  [feature(21), feature(21, "survey-b")],
  [feature(21, "survey-a", null), feature(21, "survey-b", null)],
  [feature(undefined), feature(undefined)],
])("keeps separate feature identities even when their properties match", (first, second) => {
  render(<FeaturePropertyPopup features={[first, second]} />)
  expect(screen.getAllByRole("cell", { name: "$id" })).toHaveLength(2)
})

it("groups repeated hits without mutating features or accumulating counts across renders", () => {
  const features = [feature(0), feature(0)]
  features.forEach(Object.freeze)
  const view = render(<FeaturePropertyPopup features={features} />)
  expect(screen.getAllByRole("cell", { name: "$id" })).toHaveLength(1)
  expect(screen.getByText("× 2")).toBeTruthy()
  view.rerender(<FeaturePropertyPopup features={features} />)
  expect(screen.getByText("× 2")).toBeTruthy()
})

it("preserves scalar and structured values in the attribute table", () => {
  const properties = {
    enabled: true,
    retired: false,
    height: 0,
    name: "<building>",
    empty: "",
    absent: null,
    details: { zone: "A", count: 2 },
    tags: ["a", "b"],
  }
  const feature = {
    type: "Feature",
    id: 0,
    geometry: { type: "Point", coordinates: [116.4, 39.9] },
    properties,
    layer: { id: "buildings-fill", type: "fill", source: "buildings", "source-layer": "buildings" },
  } as unknown as InspectFeature
  const { container } = render(<FeaturePropertyPopup features={[feature]} />)
  for (const [key, expected] of Object.entries({
    $id: "0",
    enabled: "true",
    retired: "false",
    height: "0",
    name: "<building>",
    empty: "",
    absent: "null",
    details: '{"zone":"A","count":2}',
    tags: '["a","b"]',
  })) {
    const row = screen.getByRole("cell", { name: key }).closest("tr")!
    expect(within(row).getAllByRole("cell")[1].textContent).toBe(expected)
  }
  expect(container.querySelector("building")).toBeNull()
})
