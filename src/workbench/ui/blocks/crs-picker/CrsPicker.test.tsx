// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render } from "@testing-library/react"
import { CrsPicker } from "./CrsPicker"

afterEach(cleanup)

it("accepts registry labels and deduplicates custom entries without a description", () => {
  const view = render(
    <CrsPicker
      labels={{ searchLabel: "Search CRS", noResults: "No matches" }}
      extraItems={[{ epsg: "EPSG:4326", name: "Custom WGS", kind: "geographic" }]}
    />,
  )
  expect(view.getByRole("button", { name: /4326/ }).textContent).toContain("Custom WGS")
  fireEvent.change(view.getByRole("textbox", { name: "Search CRS" }), { target: { value: "missing" } })
  expect(view.getByText("No matches")).toBeTruthy()
})

it("navigates in displayed order and returns to search", () => {
  const view = render(<CrsPicker allowedEpsgs={["EPSG:4326", "EPSG:3857"]} />)
  const search = view.getByRole("textbox", { name: "Search coordinate reference system" })
  const first = view.getByRole("button", { name: /4326/ })
  const last = view.getByRole("button", { name: /3857/ })
  fireEvent.keyDown(search, { key: "ArrowDown" })
  expect(document.activeElement).toBe(first)
  fireEvent.keyDown(first, { key: "ArrowDown" })
  expect(document.activeElement).toBe(last)
  fireEvent.keyDown(last, { key: "ArrowUp" })
  fireEvent.keyDown(first, { key: "ArrowUp" })
  expect(document.activeElement).toBe(search)
})

it("commits the filtered result only after composition and ignores empty results", () => {
  const onChange = vi.fn()
  const view = render(<CrsPicker onChange={onChange} />)
  const search = view.getByRole("textbox")
  fireEvent.change(search, { target: { value: "3857" } })
  fireEvent.keyDown(search, { key: "Enter", isComposing: true })
  expect(onChange).not.toHaveBeenCalled()
  fireEvent.keyDown(search, { key: "Enter" })
  expect(onChange).toHaveBeenCalledWith("EPSG:3857")
  fireEvent.change(search, { target: { value: "unmatched" } })
  fireEvent.keyDown(search, { key: "Enter" })
  expect(onChange).toHaveBeenCalledTimes(1)
})
