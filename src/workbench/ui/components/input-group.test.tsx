// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "./input-group"

afterEach(cleanup)

it("focuses the search field from the addon without stealing focus from its actions", () => {
  const clear = vi.fn()
  render(
    <InputGroup controlSize="sm">
      <InputGroupInput aria-label="Layer search" />
      <InputGroupAddon align="inline-end" aria-label="Search actions">
        <span>Filter</span>
        <InputGroupButton onClick={clear}>Clear</InputGroupButton>
      </InputGroupAddon>
    </InputGroup>,
  )
  expect(screen.getByRole("group", { name: "Search actions" })).toBeTruthy()
  fireEvent.click(screen.getByText("Filter"))
  expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Layer search" }))
  const button = screen.getByRole("button", { name: "Clear" })
  button.focus()
  fireEvent.click(button)
  expect(clear).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(button)
})
