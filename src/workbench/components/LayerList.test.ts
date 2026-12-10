import { readFileSync } from "node:fs"
import { describe, expect, test } from "vitest"

const layerListSource = readFileSync(new URL("./LayerList.tsx", import.meta.url), "utf8")

describe("LayerList header", () => {
  test("matches the AppTopBar height with an integrated divider", () => {
    expect(layerListSource).toContain("h-10")
    expect(layerListSource).toContain("border-b border-border")
    expect(layerListSource).not.toContain("border-border-strong")
    expect(layerListSource).not.toContain("<Separator")
    expect(layerListSource).not.toContain("bg-border-strong")
    expect(layerListSource).not.toContain("shadow-[0_1px_0")
    expect(layerListSource).not.toContain("bg-panel-border")
  })
})
