// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { downloadSpriteMetadata } from "../lib/metadata"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import InputSprite from "./InputSprite"

vi.mock("../i18n", () => ({
  default: {
    t: (key: string) => key,
  },
}))
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      dir: () => "ltr",
    },
  }),
  Trans: ({ children }: { children?: ReactNode }) => children,
  withTranslation:
    () =>
    <P extends object>(C: ComponentType<P & { t: (key: string) => string }>) =>
    (props: P) => <C {...props} t={(key: string) => key} />,
}))
describe("spec-alignment", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("windows 2,000 icons and searches beyond the visible rows", async () => {
    const names = Array.from({ length: 2000 }, (_, index) => "icon-" + index)
    const preview = { image: "atlas.png", x: 0, y: 0, width: 16, height: 16 }
    useEditorUiStore.setState({ spritePreviews: Object.fromEntries(names.map(name => [name, preview])) })
    const onChange = vi.fn()
    render(<InputSprite names={names} onChange={onChange} />)
    expect(document.querySelectorAll("canvas")).toHaveLength(0)
    fireEvent.click(screen.getByRole("button", { name: "Choose sprite icon" }))
    const first = await screen.findByRole("button", { name: "icon-0" })
    expect(document.querySelectorAll("canvas").length).toBeLessThan(30)
    const viewport = first.closest(".overflow-y-auto")
    if (!viewport) throw new Error("Missing icon viewport")
    const gridHeight = viewport.querySelector<HTMLElement>("[style]")?.style.getPropertyValue("--grid-height")
    fireEvent.scroll(viewport, { target: { scrollTop: Number.parseInt(gridHeight ?? "", 10) - 288 } })
    expect(screen.getByRole("button", { name: "icon-1999" })).toBeTruthy()
    expect(document.querySelectorAll("canvas").length).toBeLessThan(30)
    fireEvent.change(screen.getByLabelText("Search icons"), { target: { value: " ICON-1357 " } })
    expect(document.querySelectorAll("canvas")).toHaveLength(1)
    fireEvent.click(screen.getByRole("button", { name: "icon-1357" }))
    expect(onChange).toHaveBeenCalledWith("icon-1357")
  })

  it("orders numbered icons naturally and preserves the selected source-qualified name", async () => {
    const names = ["poi:park-12", "poi:park-2"]
    render(<InputSprite names={names} value="poi:park-2" onChange={vi.fn()} />)
    fireEvent.click(screen.getByRole("button", { name: "Choose sprite icon" }))
    const selected = await screen.findByRole("button", { name: "poi:park-2", pressed: true })
    expect(selected.textContent).toBe("poi:park-2")
    expect(screen.getAllByRole("button", { name: /^poi:/ })[0]).toBe(selected)
    expect(names).toEqual(["poi:park-12", "poi:park-2"])
  })

  it("closes layer details when opening icon management without changing the sprite", async () => {
    const onChange = vi.fn()
    useEditorUiStore.getState().setSelectedLayer(4, "stations")
    render(<InputSprite names={[]} onChange={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: "Choose sprite icon" }))
    fireEvent.click(await screen.findByRole("button", { name: "Manage icons" }))
    expect(useEditorUiStore.getState()).toMatchObject({
      activeSideView: "icons",
      selectedLayerIndex: null,
      selectedLayerOriginalId: undefined,
    })
    expect(onChange).not.toHaveBeenCalled()
  })

  it("filters by atlas and query without changing the selected icon until a tile is clicked", async () => {
    const onChange = vi.fn()
    const spriteSources = [
      { id: "default", icons: ["pin", "road:marker"] },
      { id: "poi", icons: ["poi:pin", "poi:shop"] },
    ]
    useEditorUiStore.setState({ spriteSources })
    render(<InputSprite names={spriteSources.flatMap(source => source.icons)} onChange={onChange} />)
    const trigger = screen.getByRole("button", { name: "Choose sprite icon" })
    fireEvent.click(trigger)
    const selector = await screen.findByRole("combobox", { name: "Icon source" })
    expect(selector.textContent).toBe("All")
    expect(screen.getByRole("button", { name: "pin" })).toBeTruthy()
    fireEvent.change(screen.getByLabelText("Search icons"), { target: { value: "PIN" } })
    fireEvent.click(selector)
    fireEvent.keyDown(screen.getByRole("option", { name: "poi" }), { key: "Enter" })
    expect(screen.queryByRole("button", { name: "pin" })).toBeNull()
    expect(screen.queryByRole("button", { name: "poi:shop" })).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "poi:pin" }))
    expect(onChange).toHaveBeenCalledWith("poi:pin")
    await waitFor(() => expect(screen.queryByRole("combobox", { name: "Icon source" })).toBeNull())
    fireEvent.click(trigger)
    expect((await screen.findByRole("combobox", { name: "Icon source" })).textContent).toBe("All")
    expect(screen.getByRole("button", { name: "poi:shop" })).toBeTruthy()
  })

  it("loads sprite atlas previews and selects the namespaced icon", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
      String(url).includes(".json")
        ? new Response(
            JSON.stringify({
              pin: {
                x: 4,
                y: 8,
                width: 16,
                height: 24,
              },
            }),
          )
        : ({
            ok: true,
            blob: async () =>
              new Blob(["image"], {
                type: "image/png",
              }),
          } as Response),
    )
    try {
      const names = await downloadSpriteMetadata(
        [
          {
            id: "poi",
            url: "https://example.test/sprite?key=x",
          },
        ],
        (spritePreviews) =>
          useEditorUiStore.setState({
            spritePreviews,
          }),
      )
      expect(fetch.mock.calls[1][0]).toBe("https://example.test/sprite.png?key=x")
      expect(useEditorUiStore.getState().spritePreviews["poi:pin"]).toMatchObject({
        x: 4,
        y: 8,
        width: 16,
        height: 24,
      })
      const onChange = vi.fn()
      render(<InputSprite names={names} onChange={onChange} />)
      fireEvent.click(
        screen.getByRole("button", {
          name: "Choose sprite icon",
        }),
      )
      const option = await screen.findByRole("button", {
        name: "poi:pin",
      })
      expect(option.querySelector("canvas")?.width).toBe(16)
      expect(option.querySelector("canvas")?.height).toBe(24)
      expect(useEditorUiStore.getState().spritePreviews["poi:pin"].image).toMatch(/^data:image\/png;base64,/)
      fireEvent.click(option)
      expect(onChange).toHaveBeenCalledWith("poi:pin")
    } finally {
      fetch.mockRestore()
    }
  })
})
