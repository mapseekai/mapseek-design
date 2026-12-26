// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { FieldPicker } from "./FieldPicker"

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (s: string) => s }) }))
afterEach(cleanup)

it("opens the custom input without committing an empty key and preserves surrounding spaces", async () => {
  const onChange = vi.fn()
  const picker = (value: string) => (
    <FieldPicker value={value} layerFields={[{ name: "w", sampleValues: [1], inferredType: "number" }]}
      onChange={onChange} />
  )
  const view = render(picker("w"))
  fireEvent.click(screen.getByRole("combobox"))
  fireEvent.keyDown(screen.getByRole("option", { name: "Custom field..." }), { key: "Enter" })
  const input = await screen.findByRole("textbox", { name: "Custom property name" })
  expect(onChange).not.toHaveBeenCalled()
  fireEvent.change(input, { target: { value: " w " } })
  fireEvent.blur(input)
  await waitFor(() => expect(onChange).toHaveBeenCalledExactlyOnceWith(" w "))
  view.rerender(picker(" w "))
  view.rerender(picker("w"))
  expect(screen.queryByRole("textbox")).toBeNull()
})
