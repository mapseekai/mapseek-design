import { afterEach, beforeAll, describe, expect, it } from "vitest"
import i18n from "../i18n"
import { friendlyGroupName, friendlyLayerName } from "./layer-names"

describe("friendlyLayerName", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en")
  })

  afterEach(async () => {
    await i18n.changeLanguage("en")
  })

  it("prefers metadata name", () => {
    expect(friendlyLayerName({ id: "road_major", metadata: { name: "城市主干道" } })).toBe(
      "城市主干道",
    )
  })
  it("translates common id tokens in en locale", () => {
    expect(friendlyLayerName({ id: "landuse_residential" })).toBe("Land use · Residential")
    expect(friendlyLayerName({ id: "waterway_line_label" })).toBe("Waterway · Line · Label")
  })
  it("translates common id tokens in zh locale", async () => {
    await i18n.changeLanguage("zh")
    expect(friendlyLayerName({ id: "landuse_residential" })).toBe("土地利用 · 居住区")
    expect(friendlyLayerName({ id: "waterway_line_label" })).toBe("河流 · 线 · 注记")
  })
  it("returns null for unknown ids", () => {
    expect(friendlyLayerName({ id: "xyz_layer_1" })).toBeNull()
  })
  it("falls back to the prefix for groups in en and zh locales", async () => {
    expect(friendlyGroupName("road")).toBe("Road")
    expect(friendlyGroupName("custom")).toBe("custom")
    await i18n.changeLanguage("zh")
    expect(friendlyGroupName("road")).toBe("道路")
    expect(friendlyGroupName("custom")).toBe("custom")
  })
})
