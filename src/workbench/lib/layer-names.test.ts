import { describe, expect, it } from "vitest"
import { friendlyGroupName, friendlyLayerName } from "./layer-names"

describe("friendlyLayerName", () => {
  it("prefers metadata name", () => {
    expect(friendlyLayerName({ id: "road_major", metadata: { name: "城市主干道" } })).toBe(
      "城市主干道",
    )
  })
  it("translates common id tokens", () => {
    expect(friendlyLayerName({ id: "landuse_residential" })).toBe("土地利用 · 居住区")
    expect(friendlyLayerName({ id: "waterway_line_label" })).toBe("河流 · 线 · 注记")
  })
  it("returns null for unknown ids", () => {
    expect(friendlyLayerName({ id: "xyz_layer_1" })).toBeNull()
  })
  it("falls back to the prefix for groups", () => {
    expect(friendlyGroupName("road")).toBe("道路")
    expect(friendlyGroupName("custom")).toBe("custom")
  })
})
