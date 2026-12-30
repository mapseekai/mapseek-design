// @vitest-environment jsdom
import type { TFunction } from "i18next"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { AppToolbarInternal } from "./AppToolbar"
import logoUrl from "../assets/mapseek-mark.svg?url"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

const props = {
  t: ((key: string) => key) as unknown as TFunction,
  i18n: {} as never,
  tReady: true,
  mapStyle: { version: 8 as const, id: "style-id", name: "Sample Style", sources: {}, layers: [] },
}
afterEach(() => {
  useEditorUiStore.setState(useEditorUiStore.getInitialState())
  vi.unstubAllGlobals()
  cleanup()
})

it("previews the map and returns to the same selected layer without modifying the style", () => {
  const onStyleChanged = vi.fn()
  useEditorUiStore.setState({ panelsVisible: true, selectedLayerIndex: 2 })
  render(<AppToolbarInternal {...props} onStyleChanged={onStyleChanged} />)
  fireEvent.click(screen.getByRole("button", { name: "Show map" }))
  expect(useEditorUiStore.getState().panelsVisible).toBe(false)
  fireEvent.click(screen.getByRole("button", { name: "Show panels" }))
  expect(useEditorUiStore.getState()).toMatchObject({ panelsVisible: true, selectedLayerIndex: 2 })
  expect(onStyleChanged).not.toHaveBeenCalled()
})

it("renders the compact toolbar, open action and map tools", () => {
  const { container } = render(
    <AppToolbarInternal {...props}>
      <button>点选要素改样式</button>
    </AppToolbarInternal>,
  )
  expect(screen.getByRole("button", { name: "Open Style" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "点选要素改样式" })).toBeTruthy()
  expect(container.querySelector("nav")?.className).toContain("h-12")
  expect(screen.getByText("Mapseek Design")).toBeTruthy()
  expect(container.querySelector("nav img")?.getAttribute("src")).toBe(logoUrl)
})

it("runs save, primary action, export menu items, and host more actions", async () => {
  const onSave = vi.fn().mockResolvedValue(undefined)
  const onPublish = vi.fn()
  const onExportJson = vi.fn()
  const onExportPng = vi.fn()
  const onShare = vi.fn()

  const view = render(
    <AppToolbarInternal
      {...props}
      onSave={onSave}
      primaryAction={<button type="button" onClick={onPublish}>Publish</button>}
      onExportJson={onExportJson}
      onExportPng={onExportPng}
      moreActions={[{ id: "share", label: "Share link", onSelect: onShare }]}
    />,
  )

  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  fireEvent.click(screen.getByRole("button", { name: "Publish" }))
  expect(onSave).toHaveBeenCalledOnce()
  expect(onPublish).toHaveBeenCalledOnce()

  fireEvent.click(screen.getByRole("button", { name: "More actions" }))
  expect(await screen.findByText("Export")).toBeTruthy()
  fireEvent.click(screen.getByRole("menuitem", { name: "Style JSON" }))
  expect(onExportJson).toHaveBeenCalledOnce()

  fireEvent.click(screen.getByRole("button", { name: "More actions" }))
  fireEvent.click(await screen.findByRole("menuitem", { name: "Map image (PNG)" }))
  expect(onExportPng).toHaveBeenCalledOnce()

  fireEvent.click(screen.getByRole("button", { name: "More actions" }))
  fireEvent.click(await screen.findByRole("menuitem", { name: "Share link" }))
  expect(onShare).toHaveBeenCalledOnce()

  view.rerender(<AppToolbarInternal {...props} onSave={onSave} saveDisabled />)
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  expect(onSave).toHaveBeenCalledOnce()
})

it("toggles attribute inspection through the existing map state without changing the style", () => {
  const setMapState = vi.fn()
  const onStyleChanged = vi.fn()
  const view = render(
    <AppToolbarInternal
      {...props}
      setMapState={setMapState}
      onStyleChanged={onStyleChanged}
    />,
  )
  const button = screen.getByRole("button", { name: "Inspect features" })
  expect(button.getAttribute("aria-pressed")).toBe("false")
  fireEvent.click(button)
  expect(setMapState).toHaveBeenLastCalledWith("inspect")
  view.rerender(
    <AppToolbarInternal
      {...props}
      setMapState={setMapState}
      inspectModeEnabled
      onStyleChanged={onStyleChanged}
    />,
  )
  expect(
    screen.getByRole("button", { name: "Inspect features" }).getAttribute("aria-pressed"),
  ).toBe("true")
  fireEvent.click(screen.getByRole("button", { name: "Inspect features" }))
  expect(setMapState).toHaveBeenLastCalledWith("map")
  expect(onStyleChanged).not.toHaveBeenCalled()
})

it("hides inspection without a map state handler", () => {
  render(<AppToolbarInternal {...props} />)
  expect(screen.queryByRole("button", { name: "Inspect features" })).toBeNull()
})
