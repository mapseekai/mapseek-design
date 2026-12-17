import { expect, it } from "vitest"
import { mapNotesSchema } from "./map-design-notes"

it("keeps coordinate notes alongside existing layer notes without inventing a layer", () => {
  const note = {
    id: "a",
    text: "调整此处",
    resolved: false,
    scope: "location",
    target: { anchor: [121, 31] },
  }
  const layer = {
    ...note,
    id: "b",
    scope: "layer",
    target: {
      ...note.target,
      layerId: "park",
      sourceId: "data",
      geometryType: "Polygon",
      properties: {},
    },
  }
  expect(mapNotesSchema.parse([note, layer])).toEqual([note, layer])
  expect(mapNotesSchema.safeParse([{ ...note, target: { anchor: [0] } }]).success).toBe(false)
})
