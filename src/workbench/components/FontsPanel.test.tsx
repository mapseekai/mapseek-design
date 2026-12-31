// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import i18n from "../i18n"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import style from "../lib/style"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
import FontsPanel from "./FontsPanel"

describe("Fonts panel", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en")
  })

  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })

  it("requires a glyph template and confirms replacement before changing the style", async () => {
    const onStyleChanged = vi.fn()
    const mapStyle = { ...style.emptyStyle, glyphs: "/old/{fontstack}/{range}.pbf" }
    render(<FontsPanel mapStyle={mapStyle} onStyleChanged={onStyleChanged} />)
    fireEvent.click(screen.getByRole("button", { name: "Add font" }))
    const dialog = within(await screen.findByRole("dialog"))
    const field = dialog.getByRole("textbox", { name: "Glyphs URL" })
    const replace = dialog.getByRole("button", { name: "Replace" })
    fireEvent.change(field, { target: { value: "/fonts" } })
    expect(replace.hasAttribute("disabled")).toBe(true)
    const glyphs = "/fonts/{fontstack}/{range}.pbf"
    fireEvent.change(field, { target: { value: glyphs } })
    expect(onStyleChanged).not.toHaveBeenCalled()
    fireEvent.click(replace)
    expect(onStyleChanged).toHaveBeenCalledWith({ ...mapStyle, glyphs })
  })

  it("sets and clears the glyph URL without editing the other resources", async () => {
    const onStyleChanged = vi.fn()
    const mapStyle = { ...style.emptyStyle, sprite: "https://example.test/sprite" }
    const { rerender } = render(<FontsPanel mapStyle={mapStyle} onStyleChanged={onStyleChanged} />)

    screen.getByRole("heading", { name: "Fonts" })
    screen.getByText("No fonts available.")
    expect(screen.queryByRole("button", { name: "Add New Source" })).toBeNull()
    expect(screen.queryByRole("textbox", { name: "Sprite URL" })).toBeNull()
    expect(screen.queryByRole("searchbox", { name: "Search fonts" })).toBeNull()

    expect(screen.queryByRole("textbox", { name: "Glyphs URL" })).toBeNull()
    expect(screen.queryByRole("heading", { name: "Available fonts" })).toBeNull()
    const original = "/original/{fontstack}/{range}.pbf"
    rerender(<FontsPanel mapStyle={{ ...mapStyle, glyphs: original }} onStyleChanged={onStyleChanged} />)
    const glyphs = "https://example.test/fonts/{fontstack}/{range}.pbf"
    for (const action of ["Cancel", "Save"]) {
      const card = await screen.findByRole("button", { name: /Font service/ })
      expect(card.hasAttribute("aria-expanded")).toBe(false)
      fireEvent.click(card)
      const dialog = within(await screen.findByRole("dialog", { name: "Edit font service" }))
      const field = dialog.getByRole("textbox", { name: "Glyphs URL" })
      expect(field).toHaveProperty("value", original)
      fireEvent.change(field, { target: { value: glyphs } })
      fireEvent.blur(field)
      expect(onStyleChanged).not.toHaveBeenCalled()
      fireEvent.click(dialog.getByRole("button", { name: action }))
    }
    expect(onStyleChanged).toHaveBeenLastCalledWith({ ...mapStyle, glyphs })
    rerender(<FontsPanel mapStyle={{ ...mapStyle, glyphs }} onStyleChanged={onStyleChanged} />)
    fireEvent.click(await screen.findByRole("button", { name: /Font service/ }))
    fireEvent.click(await screen.findByRole("button", { name: "Remove font service" }))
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

  it("reuses layer fonts during search and refreshes them on style changes", () => {
    const readFont = vi.fn(() => ["City Sans"])
    const mapStyle: typeof style.emptyStyle = {
      ...style.emptyStyle,
      layers: [{ id: "city", type: "symbol", source: "places", layout: { get "text-font"() { return readFont() } } }],
    }
    const view = render(<FontsPanel mapStyle={mapStyle} onStyleChanged={vi.fn()} />)
    screen.getByText("City Sans")
    readFont.mockClear()
    fireEvent.change(screen.getByLabelText("Search fonts"), { target: { value: "sans" } })
    expect(readFont).not.toHaveBeenCalled()
    view.rerender(<FontsPanel mapStyle={{ ...mapStyle, layers: [
      { id: "town", type: "symbol", source: "places", layout: { "text-font": ["Town Sans"] } },
    ] }} onStyleChanged={vi.fn()} />)
    screen.getByText("Town Sans")
    expect(screen.queryByText("City Sans")).toBeNull()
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

  it("preserves font URLs and Unicode ranges across both editors", async () => {
    const change = vi.fn()
    const fonts = { Sans: "sans.woff2", Serif: [{ url: "serif.woff2", "unicode-range": ["U+4E00-9FFF"] }] }
    const mapStyle = { ...style.emptyStyle, "font-faces": fonts }
    render(<FontsPanel mapStyle={mapStyle} onStyleChanged={change} />)
    fireEvent.click(screen.getByRole("button", { name: /Sans/ }))
    const dialog = within(await screen.findByRole("dialog"))
    const names = dialog.getAllByLabelText("Font name")
    fireEvent.change(names[0], { target: { value: "Serif" } })
    expect(dialog.getByRole("button", { name: "Apply" })).toHaveProperty("disabled", true)
    fireEvent.change(names[0], { target: { value: "Sans" } })
    fireEvent.change(dialog.getAllByLabelText("Font file URL")[0], { target: { value: "new.woff2" } })
    fireEvent.click(dialog.getByRole("tab", { name: "JSON" }))
    const next = { ...fonts, Sans: "new.woff2" }
    expect(JSON.parse((await waitForJsonEditor()).state.doc.toString())).toEqual(next)
    fireEvent.click(dialog.getByRole("tab", { name: "Visual" }))
    expect(change).not.toHaveBeenCalled()
    fireEvent.click(dialog.getByRole("button", { name: "Apply" }))
    expect(change).toHaveBeenCalledWith({ ...mapStyle, "font-faces": next })
  })

  it("adds, displays with type tags, and resets custom fonts alongside the PBF font service", async () => {
    const onStyleChanged = vi.fn()
    const mapStyle = { ...style.emptyStyle, glyphs: "https://example.test/fonts/{fontstack}/{range}.pbf" }
    const { rerender } = render(<FontsPanel mapStyle={mapStyle} onStyleChanged={onStyleChanged} />)

    const serviceCard = await screen.findByRole("button", { name: /Font service/ })
    within(serviceCard).getByText("PBF")

    fireEvent.click(screen.getByRole("button", { name: "Add font" }))
    const dialog = within(await screen.findByRole("dialog"))
    fireEvent.click(dialog.getByRole("tab", { name: "Custom fonts" }))
    fireEvent.click(dialog.getByRole("button", { name: "Add font" }))
    fireEvent.change(dialog.getByRole("textbox", { name: "Font name" }), { target: { value: "Brand Sans" } })
    fireEvent.change(dialog.getByRole("textbox", { name: "Font file URL" }), {
      target: { value: "https://cdn.example.test/BrandSans.woff2" },
    })
    fireEvent.click(dialog.getByRole("button", { name: "Apply" }))

    expect(onStyleChanged).toHaveBeenCalledWith({
      ...mapStyle,
      "font-faces": { "Brand Sans": "https://cdn.example.test/BrandSans.woff2" },
    })

    const withCustomFonts = {
      ...mapStyle,
      "font-faces": {
        "Brand Sans": "https://cdn.example.test/BrandSans.woff2",
      },
    }
    rerender(<FontsPanel mapStyle={withCustomFonts} onStyleChanged={onStyleChanged} />)

    const customCard = await screen.findByRole("button", { name: /Brand Sans/ })
    within(customCard).getByText("Custom font")
    within(customCard).getByText("https://cdn.example.test/BrandSans.woff2")

    fireEvent.click(customCard)
    const editDialog = within(await screen.findByRole("dialog"))
    fireEvent.click(editDialog.getByRole("button", { name: "Reset" }))
    expect(onStyleChanged).toHaveBeenLastCalledWith({ ...withCustomFonts, "font-faces": undefined })
  })
})
