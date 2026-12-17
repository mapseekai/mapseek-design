// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"
import FeaturePropertyPopup, { type InspectFeature } from "./MapMaplibreGlFeaturePropertyPopup"

afterEach(cleanup)

const feature = (
  id: string | number | undefined,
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
    const row = screen.getByRole("cell", { name: key }).closest("tr")
    if (!row) throw new Error(`Expected row for ${key}`)
    expect(within(row).getAllByRole("cell")[1].textContent).toBe(expected)
  }
  expect(container.querySelector("building")).toBeNull()
})

it("indexes mixed feature identities and group attributes without comparing unrelated hits", () => {
  const different = feature(1)
  different.properties = { class: "primary" }
  let idReads = 0
  const many = Array.from({ length: 120 }, (_, index) =>
    Object.defineProperty(feature(index + 2), "id", {
      get() {
        idReads += 1
        return index + 2
      },
    }),
  )
  const features = [
    feature(1), feature("1"), feature(1, "survey-a", "buildings"),
    different, feature(1), feature(1, "survey-b"), ...many,
  ]
  render(<FeaturePropertyPopup features={features} />)
  expect(screen.getByText("× 2")).toBeTruthy()
  expect(screen.getAllByText("$id", { selector: "td" })).toHaveLength(features.length - 1)
  expect(idReads).toBeLessThanOrEqual(many.length * 3)
})

it("keeps the full source title accessible when truncated and the count separate", () => {
  const name = "very-long-boundary-layer-name-that-exceeds-the-popup"
  const hit = feature(0, "openmaptiles", name)
  render(<FeaturePropertyPopup features={[hit, hit]} />)
  const title = screen.getByTitle("openmaptiles / " + name)
  expect(title.classList.contains("truncate")).toBe(true)
  expect(title.textContent).toBe("openmaptiles / " + name)
  expect(screen.getByText("× 2")).toBeTruthy()
})
