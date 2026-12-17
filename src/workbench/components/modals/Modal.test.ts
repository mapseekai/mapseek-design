// @vitest-environment jsdom
import { createElement } from "react"
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"
import source from "./Modal.tsx?raw"
import Modal from "./Modal"

afterEach(cleanup)

test.each([undefined, "gallery"] as const)("renders standard dialog slots for layout %s", (layout) => {
  render(createElement(Modal, { isOpen: true, onOpenToggle: vi.fn(), title: "Styles", layout }, "Body"))
  const dialog = screen.getByRole("dialog", { name: "Styles" })
  const header = dialog.querySelector('[data-slot="dialog-header"]')
  const body = dialog.querySelector('[data-slot="dialog-body"]')
  expect(header?.textContent).toContain("Styles")
  expect(body?.textContent).toBe("Body")
  expect(header?.classList.contains("ps-6")).toBe(layout === "gallery")
  expect(body?.classList.contains("sm:px-6")).toBe(layout === "gallery")
  if (!layout) {
    expect(header?.classList.contains("p-4")).toBe(true)
    expect(body?.classList.contains("p-4")).toBe(true)
  }
})

test("delegates dismissal and spacing to the shared dialog", () => {
  expect(source).toContain("disablePointerDismissal={!underlayClickExits}")
  expect(source).not.toContain("StyleEditorModal")
  expect(source).not.toContain("px-6")
})
