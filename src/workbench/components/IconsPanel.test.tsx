// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import i18n from "../i18n"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import style from "../lib/style"
import IconsPanel from "./IconsPanel"

describe("Icons panel", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en")
  })

  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })

  it("shows only the empty state below the header without a sprite", () => {
    render(<IconsPanel mapStyle={style.emptyStyle} onStyleChanged={vi.fn()} />)
    screen.getByText("No icons available.")
    expect(screen.queryByRole("textbox")).toBeNull()
    expect(screen.queryByRole("heading", { name: "Available icons" })).toBeNull()
    screen.getByRole("button", { name: "Add sprite" })
  })

  it("edits the single sprite URL and manages multiple sprite sources", async () => {
    const initialStyle = {
      ...style.emptyStyle,
      glyphs: "https://example.test/fonts/{fontstack}/{range}.pbf",
      sprite: "https://example.test/sprite",
    }
    const onStyleChanged = vi.fn()
    function Editor() {
      const [mapStyle, setMapStyle] = useState<typeof style.emptyStyle>(initialStyle)
      return (
        <IconsPanel
          mapStyle={mapStyle}
          onStyleChanged={(updated) => {
            onStyleChanged(updated)
            setMapStyle(updated)
          }}
        />
      )
    }
    render(<Editor />)

    screen.getByRole("heading", { name: "Icons" })
    expect(screen.queryByText("No icons available.")).toBeNull()
    expect(screen.queryByRole("button", { name: "Add New Source" })).toBeNull()
    expect(screen.queryByRole("textbox", { name: "Glyphs URL" })).toBeNull()
    expect(screen.queryByRole("textbox", { name: "Sprite URL" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /Sprite sheet/ }))
    const edit = within(await screen.findByRole("dialog", { name: "Edit sprite" }))
    const field = edit.getByRole("textbox", { name: "Sprite URL" })
    const url = "https://example.test/icons"
    fireEvent.change(field, { target: { value: url } })
    fireEvent.blur(field)
    expect(onStyleChanged).not.toHaveBeenCalled()
    fireEvent.click(edit.getByRole("button", { name: "Save" }))
    expect(onStyleChanged).toHaveBeenLastCalledWith({ ...initialStyle, sprite: url })

    fireEvent.click(await screen.findByRole("button", { name: "Add sprite" }))
    const dialog = within(await screen.findByRole("dialog"))
    const extra = "https://example.test/extra"
    fireEvent.change(dialog.getByRole("textbox", { name: "Sprite URL" }), { target: { value: extra } })
    fireEvent.click(dialog.getByRole("button", { name: "Add" }))
    expect(onStyleChanged).toHaveBeenLastCalledWith({
      ...initialStyle,
      sprite: [{ id: "default", url }, { id: "sprite1", url: extra }],
    })

    fireEvent.click(await screen.findByRole("button", { name: /Sprite sheet/ }))
    fireEvent.click(await screen.findByRole("button", { name: "Remove sprite" }))
    expect(onStyleChanged).toHaveBeenLastCalledWith({
      ...initialStyle,
      sprite: [{ id: "sprite1", url: extra }],
    })
  })

  it("searches sprite names and crops available thumbnails from their atlases", () => {
    const image = "data:image/png;base64,c3ByaXRl"
    const { spec } = useEditorUiStore.getState()
    useEditorUiStore.setState({
      spritePreviews: { "poi:pin": { image, x: 4, y: 8, width: 16, height: 24 } },
      spec: {
        ...spec,
        $root: { ...spec.$root, sprite: { ...spec.$root.sprite, values: ["poi:pin", "bus"] } },
      },
    })
    render(<IconsPanel mapStyle={style.emptyStyle} onStyleChanged={vi.fn()} />)

    screen.getByText("bus")
    const search = screen.getByRole("searchbox", { name: "Search icons" })
    fireEvent.change(search, { target: { value: "POI:" } })
    expect(screen.queryByText("bus")).toBeNull()
    const icon = screen.getByRole("listitem")
    expect(icon.textContent).toBe("poi:pin")
    expect(icon.classList.contains("rounded-lg")).toBe(true)
    expect(icon.querySelector("canvas")?.width).toBe(16)
    expect(icon.querySelector("canvas")?.height).toBe(24)

    fireEvent.change(search, { target: { value: "unknown" } })
    screen.getByText("No matching icons.")
  })


  it("lists even one named sheet below search before its icons load", () => {
    const sprite = [{ id: "交通设施", url: "https://example.test/transport" }]
    const { rerender } = render(
      <IconsPanel mapStyle={{ ...style.emptyStyle, sprite }} onStyleChanged={vi.fn()} />,
    )
    const selector = screen.getByRole("combobox", { name: "Icon source" })
    expect(selector.textContent).toBe("All")
    const search = screen.getByRole("searchbox")
    expect(search.compareDocumentPosition(selector) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(selector)
    fireEvent.keyDown(screen.getByRole("option", { name: "交通设施" }), { key: "Enter" })
    expect(selector.textContent).toBe("交通设施")
    rerender(<IconsPanel mapStyle={{ ...style.emptyStyle, sprite: sprite[0].url }} onStyleChanged={vi.fn()} />)
    expect(selector.textContent).toBe("All")
  })

  it("filters the gallery by sprite sheet without clearing search", () => {
    const spriteSources = [{ id: "default", icons: ["pin"] }, { id: "poi", icons: ["poi:pin", "poi:bus"] }]
    const { spec } = useEditorUiStore.getState()
    useEditorUiStore.setState({
      spriteSources,
      spec: { ...spec, $root: { ...spec.$root, sprite: {
        ...spec.$root.sprite, values: spriteSources.flatMap(s => s.icons),
      } } },
    })
    const sprite = spriteSources.map(({ id }) => ({ id, url: "https://example.test/" + id }))
    render(<IconsPanel mapStyle={{ ...style.emptyStyle, sprite }} onStyleChanged={vi.fn()} />)
    const selector = screen.getByRole("combobox", { name: "Icon source" })
    expect(selector.textContent).toBe("All")
    fireEvent.change(screen.getByLabelText("Search icons"), { target: { value: "PIN" } })
    expect(screen.getAllByRole("listitem")).toHaveLength(2)
    fireEvent.click(selector)
    fireEvent.keyDown(screen.getByRole("option", { name: "poi" }), { key: "Enter" })
    expect(screen.getByRole("listitem").title).toBe("poi:pin")
  })

  it("lists and searches the entire atlas without pagination", () => {
    const preview = { image: "data:image/png;base64,YQ==", x: 0, y: 0, width: 16, height: 16 }
    useEditorUiStore.setState({
      spritePreviews: Object.fromEntries(Array.from({ length: 500 }, (_, index) =>
        [`icon-${index.toString().padStart(3, "0")}`, preview],
      )),
    })
    const { container } = render(<IconsPanel mapStyle={style.emptyStyle} onStyleChanged={vi.fn()} />)
    const count = () => container.querySelectorAll("canvas").length
    expect(count()).toBe(500)
    expect(screen.queryByRole("button", { name: "Show more icons" })).toBeNull()

    const search = screen.getByRole("searchbox", { name: "Search icons" })
    fireEvent.change(search, { target: { value: "ICON-499" } })
    expect(screen.getByRole("listitem").textContent).toBe("icon-499")
    fireEvent.change(search, { target: { value: "" } })
    expect(count()).toBe(500)
  })
})
