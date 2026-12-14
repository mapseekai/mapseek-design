// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import i18n from "../i18n"
import type { StyleSpecificationWithId } from "../lib/definitions"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import style from "../lib/style"
import { ConfirmProvider } from "../ui/components/confirm-dialog"
import SourcesPanel from "./SourcesPanel"

const mapStyle: StyleSpecificationWithId = {
  ...style.emptyStyle,
  sources: { roads: { type: "geojson", data: "https://example.test/roads.geojson" } },
}

async function chooseRemove() {
  fireEvent.click(screen.getByRole("button", { name: "More actions" }))
  fireEvent.click(await screen.findByRole("menuitem", { name: "Remove 'roads' source" }))
}

describe("Data Sources panel", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en")
  })

  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })

  it("offers data source management and the add source action", () => {
    render(<SourcesPanel mapStyle={style.emptyStyle} onStyleChanged={vi.fn()} />, {
      wrapper: ConfirmProvider,
    })

    screen.getByRole("heading", { name: "Data Sources" })
    screen.getByText("No active sources.")
    expect(screen.queryByRole("tab")).toBeNull()
    expect(screen.queryByRole("textbox", { name: "Glyphs URL" })).toBeNull()
    expect(screen.queryByRole("textbox", { name: "Sprite URL" })).toBeNull()

    const trigger = screen.getByRole("button", { name: "Add New Source" })
    expect(trigger.getAttribute("data-wd-key")).toBe("sources:add-source")
    fireEvent.click(trigger)
    expect(useEditorUiStore.getState().isOpen.sources).toBe(true)
  })

  it("offers a retry action when source metadata fails", () => {
    const onRetryMetadata = vi.fn()
    render(
      <SourcesPanel mapStyle={mapStyle} onStyleChanged={vi.fn()} onRetryMetadata={onRetryMetadata} />,
      { wrapper: ConfirmProvider },
    )
    const retry = { name: "Retry source metadata" }
    expect(screen.queryByRole("button", retry)).toBeNull()

    act(() => useEditorUiStore.getState().setSources({
      roads: { type: "vector", url: "https://example.test/roads.json", layers: [], metadataLoadFailed: true },
    }))
    fireEvent.click(screen.getByRole("button", retry))
    expect(onRetryMetadata).toHaveBeenCalledTimes(1)
  })

  it("shows the reference that prevents removing a data source", async () => {
    const onStyleChanged = vi.fn()
    render(
      <SourcesPanel
        mapStyle={{ ...mapStyle, layers: [{ id: "Road labels", type: "symbol", source: "roads" }] }}
        onStyleChanged={onStyleChanged}
      />,
      { wrapper: ConfirmProvider },
    )

    await chooseRemove()
    expect(useEditorUiStore.getState().infos).toEqual([
      "Remove source references first: Road labels",
    ])
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(onStyleChanged).not.toHaveBeenCalled()
  })

  it("removes an unused data source only after confirmation", async () => {
    const onStyleChanged = vi.fn()
    render(<SourcesPanel mapStyle={mapStyle} onStyleChanged={onStyleChanged} />, {
      wrapper: ConfirmProvider,
    })

    await chooseRemove()
    const firstDialog = await screen.findByRole("dialog", { name: "Remove 'roads' source" })
    fireEvent.click(within(firstDialog).getByRole("button", { name: "Cancel" }))
    expect(onStyleChanged).not.toHaveBeenCalled()

    await chooseRemove()
    const dialog = await screen.findByRole("dialog", { name: "Remove 'roads' source" })
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }))
    await waitFor(() => {
      expect(onStyleChanged).toHaveBeenCalledWith({ ...mapStyle, sources: {} })
    })
  })
})
