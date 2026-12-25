// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import i18n from "../i18n"
import type { StyleSpecificationWithId } from "../lib/definitions"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import style from "../lib/style"
import { ConfirmProvider } from "../ui/components/confirm-dialog"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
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

  it("edits a full source in a dialog and discards cancelled changes", async () => {
    const onStyleChanged = vi.fn()
    const source = { type: "geojson" as const, data: "/roads.geojson", maxzoom: 16, attribution: "City" }
    const current = { ...mapStyle, sources: { roads: source } }
    render(<SourcesPanel mapStyle={current} onStyleChanged={onStyleChanged} />, { wrapper: ConfirmProvider })
    const card = screen.getByRole("button", { name: /roads/ })
    expect(card.hasAttribute("aria-expanded")).toBe(false)
    for (const action of ["Cancel", "Save"]) {
      fireEvent.click(card)
      const dialog = await screen.findByRole("dialog", { name: "Edit source: roads" })
      const input = within(dialog).getByRole("textbox", { name: "GeoJSON URL" })
      expect(input).toHaveProperty("value", source.data)
      fireEvent.change(input, { target: { value: "/updated.geojson" } })
      fireEvent.blur(input)
      expect(onStyleChanged).not.toHaveBeenCalled()
      fireEvent.click(within(dialog).getByRole("button", { name: action }))
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    }
    expect(onStyleChanged).toHaveBeenCalledExactlyOnceWith({
      ...current, sources: { roads: { ...source, data: "/updated.geojson" } },
    })
  })

  it("stages source conditions and an ID field until saved", async () => {
    const onStyleChanged = vi.fn()
    render(<SourcesPanel mapStyle={mapStyle} onStyleChanged={onStyleChanged} />, { wrapper: ConfirmProvider })
    for (const action of ["Cancel", "Save"]) {
      fireEvent.click(screen.getByRole("button", { name: "More actions" }))
      fireEvent.click(await screen.findByRole("menuitem", { name: "Advanced settings" }))
      const dialog = within(await screen.findByRole("dialog", { name: "Advanced settings: roads" }))
      fireEvent.click(await dialog.findByText("Feature filter"))
      fireEvent.click(dialog.getByText("Add condition"))
      fireEvent.change(dialog.getByLabelText("Feature ID property"), { target: { value: "road_id" } })
      expect(onStyleChanged).not.toHaveBeenCalled()
      fireEvent.click(dialog.getByRole("button", { name: action }))
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    }
    expect(onStyleChanged).toHaveBeenCalledExactlyOnceWith({
      ...mapStyle, sources: { roads: {
        ...mapStyle.sources.roads, promoteId: "road_id", filter: ["all", ["==", ["get", "name"], ""]],
      } },
    })
  })

  it("suggests feature ID properties from inline GeoJSON without a browser datalist", async () => {
    const data = { type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [0, 0] },
      properties: { kind: "tram", name: "Line A" } }
    const source = { type: "geojson" as const, data }
    const onStyleChanged = vi.fn()
    render(<SourcesPanel mapStyle={{ ...mapStyle, sources: { roads: source } }} onStyleChanged={onStyleChanged} />, { wrapper: ConfirmProvider })
    fireEvent.click(screen.getByRole("button", { name: "More actions" }))
    fireEvent.click(await screen.findByRole("menuitem", { name: "Advanced settings" }))
    const dialog = within(await screen.findByRole("dialog", { name: "Advanced settings: roads" }))
    const input = await dialog.findByRole("combobox", { name: "Feature ID property" })
    expect(input.hasAttribute("list")).toBe(false)
    fireEvent.focus(input)
    fireEvent.keyDown(input, { key: "ArrowDown" })
    fireEvent.click(await screen.findByRole("option", { name: "kind" }))
    expect(input).toHaveProperty("value", "kind")
    fireEvent.click(dialog.getByRole("button", { name: "Reset" }))
    expect(input).toHaveProperty("value", "")
    expect(onStyleChanged).not.toHaveBeenCalled()
  })

  it("preserves an invalid filter draft when collapsed and lets the user clear it", async () => {
    const onStyleChanged = vi.fn()
    render(<SourcesPanel mapStyle={mapStyle} onStyleChanged={onStyleChanged} />, { wrapper: ConfirmProvider })
    fireEvent.click(screen.getByRole("button", { name: "More actions" }))
    fireEvent.click(await screen.findByRole("menuitem", { name: "Advanced settings" }))
    const dialog = within(await screen.findByRole("dialog", { name: "Advanced settings: roads" }))
    const trigger = await dialog.findByRole("button", { name: /Feature filter/ })
    fireEvent.click(trigger)
    expect(dialog.getByRole("tab", { name: "Visual", selected: true })).toBeTruthy()
    fireEvent.click(dialog.getByRole("tab", { name: "JSON" }))
    const editor = await waitForJsonEditor()
    act(() => editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: "[" } }))
    await waitFor(() => expect(dialog.getByRole("tab", { name: "Visual" }).getAttribute("aria-disabled")).toBe("true"))
    fireEvent.click(trigger)
    expect(trigger.getAttribute("aria-expanded")).toBe("false")
    expect(dialog.getByRole("button", { name: "Save" })).toHaveProperty("disabled", true)
    fireEvent.click(trigger)
    expect((await waitForJsonEditor()).state.doc.toString()).toBe("[")
    fireEvent.click(dialog.getByRole("button", { name: "Clear filters" }))
    expect(dialog.getByRole("tab", { name: "Visual", selected: true })).toBeTruthy()
    expect(dialog.getByRole("button", { name: "Save" })).toHaveProperty("disabled", false)
    expect(onStyleChanged).not.toHaveBeenCalled()
  })

  it("saves clustering from the source menu without replacing the source data", async () => {
    const onStyleChanged = vi.fn()
    render(<SourcesPanel mapStyle={mapStyle} onStyleChanged={onStyleChanged} />, { wrapper: ConfirmProvider })
    fireEvent.click(screen.getByRole("button", { name: "More actions" }))
    fireEvent.click(await screen.findByRole("menuitem", { name: "Advanced settings" }))
    const dialog = within(await screen.findByRole("dialog", { name: "Advanced settings: roads" }))
    expect(dialog.queryByText("Cluster radius")).toBeNull()
    fireEvent.click(await dialog.findByRole("switch", { name: "Point clustering" }))
    fireEvent.change(dialog.getByRole("textbox", { name: "clusterRadius" }), { target: { value: "65" } })
    expect(onStyleChanged).not.toHaveBeenCalled()
    fireEvent.click(dialog.getByRole("button", { name: "Save" }))
    expect(onStyleChanged).toHaveBeenCalledExactlyOnceWith({
      ...mapStyle, sources: { roads: { ...mapStyle.sources.roads, cluster: true, clusterRadius: 65 } },
    })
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
    const firstDialog = await screen.findByRole("alertdialog", { name: "Remove 'roads' source" })
    fireEvent.click(within(firstDialog).getByRole("button", { name: "Cancel" }))
    expect(onStyleChanged).not.toHaveBeenCalled()

    await chooseRemove()
    const dialog = await screen.findByRole("alertdialog", { name: "Remove 'roads' source" })
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }))
    await waitFor(() => {
      expect(onStyleChanged).toHaveBeenCalledWith({ ...mapStyle, sources: {} })
    })
  })
})
