// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { TooltipProvider } from "../../ui/components/tooltip"
import { afterEach, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import ModalAdd from "./ModalAdd"

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { dir: () => "ltr" } }),
}))
afterEach(() => {
  cleanup()
  useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
})

it("adds a vector layer after metadata arrives and preserves manual input on refresh", () => {
  useEditorUiStore.setState({ sourceNames: { vector: "市级行政边界" } })
  const onLayersChange = vi.fn()
  const onOpenToggle = vi.fn()
  const view = (layers: string[]) => (
    <TooltipProvider>
      <ModalAdd
        isOpen
        layers={[]}
        sources={{ vector: { type: "vector", layers } }}
        onLayersChange={onLayersChange}
        onOpenToggle={onOpenToggle}
      />
    </TooltipProvider>
  )
  const { rerender } = render(view([]))
  expect(screen.getByText("市级行政边界")).toBeTruthy()
  fireEvent.change(screen.getByRole("textbox", { name: "ID" }), { target: { value: "边界" } })
  expect(screen.getByRole("button", { name: "Add Layer" }).hasAttribute("disabled")).toBe(true)
  rerender(view(["boundary"]))
  expect((screen.getByRole("combobox", { name: "Source Layer" }) as HTMLInputElement).value).toBe(
    "boundary",
  )
  expect(screen.getByRole("button", { name: "Add Layer" }).hasAttribute("disabled")).toBe(false)
  fireEvent.change(screen.getByRole("combobox", { name: "Source Layer" }), {
    target: { value: "roads" },
  })
  rerender(view(["water"]))
  fireEvent.click(screen.getByRole("button", { name: "Add Layer" }))
  expect(onLayersChange).toHaveBeenCalledWith([
    { id: "边界", type: "fill", source: "vector", "source-layer": "roads" },
  ])
  expect(onOpenToggle).toHaveBeenCalledOnce()
})

import { test } from "vitest"
import source from "./ModalAdd.tsx?raw"
test("Add Layer keeps editable fields inside the padded body and actions in the footer", () => {
  const bodyStart = source.indexOf("<DialogBody>")
  const bodyEnd = source.indexOf("</DialogBody>")
  expect(bodyStart).toBeGreaterThan(source.indexOf("<DialogContent"))
  for (const field of ["<FieldId", "<FieldType", "<FieldSource", "<FieldSourceLayer"]) {
    expect(source.indexOf(field)).toBeGreaterThan(bodyStart)
    expect(source.indexOf(field)).toBeLessThan(bodyEnd)
  }
  expect(source.indexOf("<DialogFooter>")).toBeGreaterThan(bodyEnd)
  expect(source).toContain('<DialogContent title={t("Add Layer")}')
})
