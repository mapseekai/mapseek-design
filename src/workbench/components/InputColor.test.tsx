// @vitest-environment jsdom

import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, useState } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useActiveColorStore } from "../lib/store/active-color-store"

afterEach(() => {
  cleanup()
  useActiveColorStore.getState().clearActiveColor()
})

vi.mock("../ui/components/popover", () => ({
  Popover: ({
    children,
    open,
    onOpenChange,
  }: {
    children: ReactNode
    open?: boolean
    onOpenChange?: (open: boolean) => void
  }) => (
    <div data-popover-root>
      {children}
      {open && <button onClick={() => onOpenChange?.(false)}>Close test picker</button>}
    </div>
  ),
  PopoverContent: ({ children }: { children: ReactNode }) => (
    <div data-popover-content>{children}</div>
  ),
  PopoverTrigger: ({ children, render }: { children?: ReactNode; render?: ReactElement }) => {
    const trigger = render ?? Children.only(children)

    if (!isValidElement<Record<string, unknown>>(trigger)) {
      throw new Error("PopoverTrigger expects a single element")
    }

    return cloneElement(trigger, { "data-popover-trigger": "" })
  },
}))

import { StyleColorInput } from "../ui/blocks/style-color-input/index"
import InputColor from "./InputColor"

describe("InputColor", () => {
  it("renders the popover trigger as a native button", () => {
    const markup = renderToStaticMarkup(
      <InputColor aria-label="颜色" value="#ffffff" default="#000000" onChange={() => {}} />,
    )

    expect(markup).toContain('type="button"')
    expect(markup).not.toContain('<div class="h-6 w-6 shrink-0 cursor-pointer border border-input"')
  })

  it("keeps the editable color input out of the popover trigger tree", () => {
    const markup = renderToStaticMarkup(
      <InputColor aria-label="颜色" value="#ffffff" default="#000000" onChange={() => {}} />,
    )

    expect(markup).toContain("<input")
    expect(markup).not.toMatch(/<input[^>]*data-popover-trigger/)
  })

  it("keeps input-only mode editable while using a separate popover anchor", () => {
    const markup = renderToStaticMarkup(
      <StyleColorInput
        aria-label="input only"
        mode="input"
        value="#ffffff"
        onTextChange={() => {}}
      />,
    )

    expect(markup).toContain('aria-label="input only"')
    expect(markup).toContain('aria-hidden="true"')
    expect(markup).not.toMatch(/<input[^>]*data-popover-trigger/)
  })

  it("supports input before swatch layout", () => {
    const markup = renderToStaticMarkup(
      <StyleColorInput
        aria-label="input first"
        layout="input-swatch"
        mode="button-input"
        value="#ffffff"
        onTextChange={() => {}}
      />,
    )

    expect(markup.indexOf("<input")).toBeGreaterThanOrEqual(0)
    expect(markup.indexOf('type="button"')).toBeGreaterThanOrEqual(0)
    expect(markup.indexOf("<input")).toBeLessThan(markup.indexOf('type="button"'))
  })
})

describe("color edit lifecycle", () => {
  it("flushes the latest opacity on close and restores it on reopen", () => {
    vi.useFakeTimers()
    try {
      const onChange = vi.fn()
      function Controlled() {
        const [value, setValue] = useState("#000000")
        return (
          <InputColor
            aria-label="Layer color"
            value={value}
            onChange={(next) => {
              onChange(next)
              if (typeof next === "string") setValue(next)
            }}
          />
        )
      }

      render(<Controlled />)
      const input = screen.getByLabelText<HTMLInputElement>("Layer color", { selector: "input" })
      fireEvent.focus(input)
      const alpha = screen.getByRole("slider", { name: "Opacity" })
      fireEvent.keyDown(alpha, { key: "PageDown" })
      fireEvent.keyDown(alpha, { key: "PageDown" })

      fireEvent.blur(input)
      fireEvent.click(screen.getByText("Close test picker", { selector: "button" }))
      expect(input.value).toBe("#000C")
      expect(onChange.mock.calls).toEqual([
        ["rgba(0, 0, 0, 0.9)"],
        ["rgba(0, 0, 0, 0.8)"],
      ])

      fireEvent.focus(input)
      expect(screen.getByRole("slider", { name: "Opacity" }).getAttribute("aria-valuenow")).toBe("80")
    } finally {
      vi.useRealTimers()
    }
  })

  it("closes the color editor without a duplicate commit and accepts external undo", () => {
    const onChange = vi.fn()
    const view = render(
      <InputColor aria-label="History color" value="#ecf2f0" onChange={onChange} />,
    )
    const input = screen.getByRole("textbox", { name: "History color" })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: "#224466" } })
    view.rerender(<InputColor aria-label="History color" value="#224466" onChange={onChange} />)
    fireEvent.blur(input)
    fireEvent.click(screen.getByText("Close test picker", { selector: "button" }))
    view.rerender(<InputColor aria-label="History color" value="#ecf2f0" onChange={onChange} />)
    expect((input as HTMLInputElement).value).toBe("#ecf2f0")
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith("#224466")
  })
})

it.each([
  ["#333344", "#334"],
  ["#334", "#334"],
  ["#aabbccdd", "#abcd"],
  ["#AABBCC80", "#AABBCC80"],
  ["#123456", "#123456"],
])("displays default %s in lossless shorthand without rewriting it", (value, expected) => {
  const onChange = vi.fn()
  render(<InputColor default={value} aria-label="颜色" onChange={onChange} />)
  const input = screen.getByRole("textbox") as HTMLInputElement
  expect(input.value).toBe(expected)
  fireEvent.focus(input)
  expect(input.value).toBe(expected)
  expect(onChange).not.toHaveBeenCalled()
  fireEvent.change(input, { target: { value: "#112233" } })
  expect(input.value).toBe("#112233")
  fireEvent.blur(input)
  expect(input.value).toBe("#123")
  expect(onChange).toHaveBeenCalledWith("#112233")
})
