// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, expect, it, vi } from "vitest"
import i18n from "../i18n"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
import JsonFieldButton from "./JsonFieldButton"

beforeAll(async () => { await i18n.changeLanguage("en") })
afterEach(cleanup)

it("preserves font URLs and Unicode ranges across both editors", async () => {
  const change = vi.fn()
  const fonts = { Sans: "sans.woff2", Serif: [{ url: "serif.woff2", "unicode-range": ["U+4E00-9FFF"] }] }
  render(<JsonFieldButton label="Fonts" visual="fonts" lintType="json" spec={{ type: "fontFaces" }}
    propertyKey="font-faces" value={fonts} onChange={change} />)
  fireEvent.click(screen.getByTitle("Fonts"))
  const names = screen.getAllByLabelText("Font name")
  fireEvent.change(names[0], { target: { value: "Serif" } })
  expect(screen.getByRole("button", { name: "Apply" })).toHaveProperty("disabled", true)
  fireEvent.change(names[0], { target: { value: "Sans" } })
  fireEvent.change(screen.getAllByLabelText("Font file URL")[0], { target: { value: "new.woff2" } })
  fireEvent.click(screen.getByRole("button", { name: "JSON" }))
  const next = { ...fonts, Sans: "new.woff2" }
  expect(JSON.parse((await waitForJsonEditor()).state.doc.toString())).toEqual(next)
  fireEvent.click(screen.getByRole("button", { name: "Visual" }))
  expect(change).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: "Apply" }))
  expect(change).toHaveBeenCalledWith(next)
})

it("keeps nested variable types when editing a boolean", () => {
  const change = vi.fn()
  const value = { enabled: false, values: [0, null, "0"] }
  render(<JsonFieldButton visual="variable" label="config" value={value} lintType="json" onChange={change} />)
  fireEvent.click(screen.getByTitle("config"))
  fireEvent.click(screen.getByRole("switch"))
  fireEvent.click(screen.getByRole("button", { name: "Apply" }))
  expect(change).toHaveBeenCalledWith({ ...value, enabled: true })
})
