// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { TooltipProvider } from "../../ui/components/tooltip"
import type { Map as MapLibreMap } from "maplibre-gl"
import ModalExport from "./ModalExport"
import type { StyleSpecificationWithId } from "../../lib/definitions"

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { dir: () => "ltr" } }),
}))
const style = {
  id: "s",
  version: 8,
  name: "城市 底图",
  sources: {},
  layers: [],
} as unknown as StyleSpecificationWithId

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:style")
  URL.revokeObjectURL = vi.fn()
})
afterEach(cleanup)

function view(props: Partial<Parameters<typeof ModalExport>[0]> = {}) {
  return render(
    <TooltipProvider>
      <ModalExport isOpen onOpenToggle={() => {}} mapStyle={style} {...props} />
    </TooltipProvider>,
  )
}

it("offers JSON and PNG, with JSON reflecting the current style", () => {
  view()
  expect(screen.getByText("Map image (PNG)")).toBeTruthy()
  const exported = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Style JSON" })
  expect(JSON.parse(exported.value)).toEqual(style)
})

it("downloads the style using a JSON filename", () => {
  const downloads: string[] = []
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download)
  })
  try {
    view()
    fireEvent.click(screen.getByRole("button", { name: "Download JSON" }))
    expect(downloads).toEqual(["城市_底图.json"])
  } finally {
    click.mockRestore()
  }
})

it("keeps JSON available and disables PNG while the map is unavailable", () => {
  view({ getMap: () => null })
  const png = screen.getByRole("tab", { name: "Map image (PNG)" })
  expect(png.hasAttribute("disabled") || png.getAttribute("aria-disabled") === "true").toBe(true)
  fireEvent.click(png)
  expect(screen.getByRole("button", { name: "Download JSON" })).toBeTruthy()
})

it("cancels a capture when its MapLibre renderer is removed before rendering", async () => {
  const listeners = new Map<string, () => void>()
  const repaint = vi.fn()
  const map = {
    once: (event: string, listener: () => void) => listeners.set(event, listener),
    off: (event: string) => listeners.delete(event),
    triggerRepaint: repaint,
  } as unknown as MapLibreMap
  view({ getMap: () => map })
  fireEvent.click(screen.getByRole("tab", { name: "Map image (PNG)" }))
  const download = screen.getByRole<HTMLButtonElement>("button", { name: "Download PNG" })
  fireEvent.click(download)
  expect(repaint).toHaveBeenCalledOnce()
  expect(download.disabled).toBe(true)

  await act(async () => listeners.get("remove")?.())
  expect(listeners.has("render")).toBe(false)
  expect(download.disabled).toBe(false)
  expect(screen.getByRole("status").textContent).toBe("Map image could not be exported.")
  expect(URL.createObjectURL).not.toHaveBeenCalled()
})

it.each([42, { label: "a" }, undefined])("preserves JSON for an unusual style name %j", name => {
  const document = { ...style, name }
  view({ mapStyle: document as StyleSpecificationWithId })
  const json = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Style JSON" })
  expect(JSON.parse(json.value)).toEqual(document)
  let download: string | undefined
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    download = this.download
  })
  try {
    fireEvent.click(screen.getByRole("button", { name: "Download JSON" }))
    if (name === undefined) expect(download).toBe("style.json")
    else expect(screen.getByText("Fix validation errors before exporting.")).toBeTruthy()
  } finally {
    click.mockRestore()
  }
})
