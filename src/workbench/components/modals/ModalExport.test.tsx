// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { TooltipProvider } from "../../ui/components/tooltip"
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

it("displays the current style JSON for preview and download", () => {
  view()
  const exported = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Style JSON" })
  expect(JSON.parse(exported.value)).toEqual(style)
})

it("downloads the style using a sanitized JSON filename", () => {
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
