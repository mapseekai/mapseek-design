// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import i18n from "../i18n"
import style from "../lib/style"
import SettingsPanel from "./SettingsPanel"

describe("SettingsPanel", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en")
  })

  afterEach(() => {
    cleanup()
  })

  it("shows provider configuration only for local place search", () => {
    const props = { mapStyle: style.emptyStyle, onStyleChanged: vi.fn() }
    const { rerender } = render(<SettingsPanel {...props} hidePlaceSearch />)
    expect(screen.queryByText("Place search")).toBeNull()
    rerender(<SettingsPanel {...props} />)
    expect(screen.getByText("Place search")).toBeTruthy()
  })

  it("omits AI model settings and configures lighting, sky, terrain, and transitions via side popovers", async () => {
    const onStyleChanged = vi.fn()
    const mapStyle = {
      ...style.emptyStyle,
      owner: "legacy",
      metadata: { "project:source": "imported" },
      state: { accent: { default: "#3881AA" } },
      layers: [{
        id: "background",
        type: "background" as const,
        paint: { "background-color": ["global-state", "accent"] as ["global-state", string] },
      }],
      sources: {
        dem: { type: "raster-dem" as const, tiles: ["https://example.test/{z}/{x}/{y}.png"] },
      },
    }

    const { rerender } = render(
      <SettingsPanel
        mapStyle={mapStyle}
        onStyleChanged={onStyleChanged}
      />,
    )

    expect(screen.queryByRole("button", { name: /AI 模型设置/ })).toBeNull()
    expect(screen.queryByRole("button", { name: "Style information and variables" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Map service keys" })).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "Lighting, sky and terrain" }))
    const transitionTrigger = screen.getByRole("button", { name: /Style transitions/ })
    within(transitionTrigger).getByText("Not configured")

    fireEvent.click(transitionTrigger)
    const popover = await screen.findByRole("dialog", { name: "Style transitions" })
    const duration = within(popover).getByLabelText("duration")
    fireEvent.change(duration, { target: { value: "500" } })
    expect(onStyleChanged).toHaveBeenCalledWith({
      ...mapStyle,
      transition: { duration: 500 },
    })

    const withTransition = { ...mapStyle, transition: { duration: 500 } }
    rerender(
      <SettingsPanel
        mapStyle={withTransition}
        onStyleChanged={onStyleChanged}
      />,
    )
    within(screen.getByRole("button", { name: /Style transitions/ })).getByText("Configured")

    fireEvent.click(within(popover).getByRole("button", { name: "Reset" }))
    expect(onStyleChanged).toHaveBeenLastCalledWith({ ...mapStyle })

    fireEvent.click(within(popover).getByRole("button", { name: "Close" }))

    const terrainTrigger = screen.getByRole("button", { name: /Terrain/ })
    expect(terrainTrigger.hasAttribute("disabled")).toBe(false)
    fireEvent.click(terrainTrigger)
    const terrainPopover = await screen.findByRole("dialog", { name: "Terrain" })
    fireEvent.change(within(terrainPopover).getByLabelText("exaggeration"), { target: { value: "1.5" } })
    expect(onStyleChanged).toHaveBeenLastCalledWith({
      ...withTransition,
      terrain: { source: "dem", exaggeration: 1.5 },
    })
  })

  it("disables the terrain popover trigger when no raster-dem source exists", () => {
    render(
      <SettingsPanel
        mapStyle={style.emptyStyle}
        onStyleChanged={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Lighting, sky and terrain" }))
    const terrainTrigger = screen.getByRole("button", { name: /Terrain/ })
    expect(terrainTrigger.hasAttribute("disabled")).toBe(true)
    screen.getByText("Add a raster DEM source to configure terrain.")
  })
})
