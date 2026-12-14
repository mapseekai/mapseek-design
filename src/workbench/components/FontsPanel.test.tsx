// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import i18n from "../i18n"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import style from "../lib/style"
import FontsPanel from "./FontsPanel"

describe("Fonts panel", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en")
  })

  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })

  it("sets and clears the glyph URL without editing the other resources", () => {
    const onStyleChanged = vi.fn()
    const mapStyle = { ...style.emptyStyle, sprite: "https://example.test/sprite" }
    const { rerender } = render(<FontsPanel mapStyle={mapStyle} onStyleChanged={onStyleChanged} />)

    screen.getByRole("heading", { name: "Fonts" })
    screen.getByText("No fonts available.")
    expect(screen.queryByRole("button", { name: "Add New Source" })).toBeNull()
    expect(screen.queryByRole("textbox", { name: "Sprite URL" })).toBeNull()
    expect(screen.queryByRole("searchbox", { name: "Search fonts" })).toBeNull()

    const field = screen.getByRole("textbox", { name: "Glyphs URL" })
    const glyphs = "https://example.test/fonts/{fontstack}/{range}.pbf"
    fireEvent.change(field, { target: { value: glyphs } })
    fireEvent.blur(field)
    expect(onStyleChanged).toHaveBeenLastCalledWith({ ...mapStyle, glyphs })

    rerender(<FontsPanel mapStyle={{ ...mapStyle, glyphs }} onStyleChanged={onStyleChanged} />)
    fireEvent.change(field, { target: { value: "" } })
    fireEvent.blur(field)
    expect(onStyleChanged).toHaveBeenLastCalledWith({ ...mapStyle, glyphs: undefined })
  })

  it("filters the available glyph names when a display-name catalog is absent", () => {
    const { spec, setSpec } = useEditorUiStore.getState()
    setSpec({
      ...spec,
      $root: {
        ...spec.$root,
        glyphs: { ...spec.$root.glyphs, values: ["Noto Sans Regular", "Roboto Bold"] },
      },
    })
    render(<FontsPanel mapStyle={style.emptyStyle} onStyleChanged={vi.fn()} />)

    screen.getByText("Noto Sans Regular")
    screen.getByText("Roboto Bold")
    const search = screen.getByRole("searchbox", { name: "Search fonts" })
    fireEvent.change(search, { target: { value: "  NOTO  " } })
    screen.getByText("Noto Sans Regular")
    expect(screen.queryByText("Roboto Bold")).toBeNull()

    fireEvent.change(search, { target: { value: "unknown" } })
    screen.getByText("No matching fonts.")
  })

  it("distinguishes font stacks in the style from names verified by the font service", () => {
    const mapStyle: typeof style.emptyStyle = {
      ...style.emptyStyle,
      layers: [
        { id: "city", type: "symbol", source: "places", layout: { "text-font": ["City Sans"] } },
        {
          id: "town",
          type: "symbol",
          source: "places",
          layout: { "text-font": ["literal", ["City Sans", "Fallback"]] },
        },
        { id: "poi", type: "symbol", source: "places", layout: { "text-font": ["get", "font"] } },
      ],
    }
    render(<FontsPanel mapStyle={mapStyle} onStyleChanged={vi.fn()} />)
    screen.getByRole("heading", { name: "Fonts used by layers" })
    expect(screen.queryByRole("heading", { name: "Available fonts" })).toBeNull()
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "City Sans",
      "Fallback",
    ])
  })

  it("shows catalog display names and their exact IDs", () => {
    useEditorUiStore.setState({
      fontNames: { "noto-sans-bold": "Noto Sans Bold", "roboto-regular": "Roboto Regular" },
    })
    render(<FontsPanel mapStyle={style.emptyStyle} onStyleChanged={vi.fn()} />)

    fireEvent.change(screen.getByRole("searchbox", { name: "Search fonts" }), {
      target: { value: "sans-bold" },
    })
    screen.getByText("Noto Sans Bold")
    screen.getByText("noto-sans-bold")
    expect(screen.queryByText("Roboto Regular")).toBeNull()
  })
})
