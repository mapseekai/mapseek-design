// @vitest-environment jsdom
import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { InputNumber } from "../form-inputs/InputNumber"
import { NumberRangeInput } from "./NumberRangeInput"

beforeEach(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
})

afterEach(cleanup)

describe("NumberRangeInput keyboard navigation", () => {
  it("accepts PageDown, Home, End, and arrow targets from the slider", () => {
    const onChange = vi.fn()
    function Controlled() {
      const [value, setValue] = useState<number | undefined>(24)
      return (
        <NumberRangeInput
          min={0}
          max={24}
          value={value}
          onChange={(next) => {
            onChange(next)
            setValue(next)
          }}
        />
      )
    }

    render(<Controlled />)
    const slider = screen.getByRole("slider", { hidden: true })
    for (const key of ["PageDown", "PageDown", "Home", "End", "ArrowLeft"]) {
      fireEvent.keyDown(slider, { key })
      fireEvent.keyUp(slider, { key })
    }
    expect(onChange.mock.calls.flat()).toEqual([14, 4, 0, 24, 23])
    expect(screen.getByRole<HTMLInputElement>("spinbutton").value).toBe("23")
  })

  it("preserves exact endpoints and steps when the minimum has extra decimal places", () => {
    const onChange = vi.fn()
    function Controlled() {
      const [value, setValue] = useState<number | undefined>(0.125)
      return (
        <NumberRangeInput
          min={0.025}
          max={0.26}
          step={0.1}
          value={value}
          onChange={(next) => {
            onChange(next)
            setValue(next)
          }}
        />
      )
    }

    render(<Controlled />)
    const slider = screen.getByRole("slider", { hidden: true })
    const field = screen.getByRole<HTMLInputElement>("spinbutton")

    fireEvent.keyDown(slider, { key: "End" })
    expect(field.value).toBe("0.26")
    fireEvent.keyDown(slider, { key: "Home" })
    expect(field.value).toBe("0.025")
    fireEvent.keyDown(slider, { key: "ArrowRight" })
    expect(field.value).toBe("0.125")
    expect(onChange.mock.calls.flat()).toEqual([0.26, 0.025, 0.125])
  })

  it("keeps decimal steps and follows a pointer press after keyboard input", () => {
    const onChange = vi.fn()
    function Controlled() {
      const [value, setValue] = useState<number | undefined>(0.5)
      return (
        <NumberRangeInput
          min={0}
          max={1}
          step={0.1}
          value={value}
          onChange={(next) => {
            onChange(next)
            setValue(next)
          }}
        />
      )
    }

    const { container } = render(<Controlled />)
    const slider = screen.getByRole("slider", { hidden: true })
    const track = container.querySelector<HTMLElement>('[data-slot="slider-track"]')
    if (!track?.parentElement) throw new Error("Slider track is missing")
    Object.defineProperty(track.parentElement, "hasPointerCapture", { value: () => false })
    const bounds = new DOMRect(0, 0, 100, 10)
    vi.spyOn(track.parentElement, "getBoundingClientRect").mockReturnValue(bounds)

    fireEvent.keyDown(slider, { key: "ArrowRight" })
    fireEvent.keyUp(slider, { key: "ArrowRight" })
    fireEvent.pointerDown(track, { button: 0, clientX: 80, clientY: 5 })
    fireEvent.pointerUp(track, { button: 0, clientX: 80, clientY: 5 })

    expect(onChange.mock.calls.flat()).toEqual([0.6, 0.9])
    expect(screen.getByRole<HTMLInputElement>("spinbutton").value).toBe("0.9")
  })
})

describe("NumberRangeInput and InputNumber invalid rollback", () => {
  it("rolls back invalid out-of-range value on blur in NumberRangeInput", () => {
    const onChange = vi.fn()
    render(<NumberRangeInput aria-label="Opacity" value={5} min={0} max={10} onChange={onChange} />)
    const input = screen.getByRole<HTMLInputElement>("spinbutton", { name: "Opacity" })

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: "99" } })
    expect(input.value).toBe("99")

    fireEvent.blur(input)
    expect(input.value).toBe("5")
    expect(onChange).not.toHaveBeenCalled()
  })

  it("keeps an imported invalid value when leaving the field without editing it", () => {
    const onChange = vi.fn()
    render(<InputNumber aria-label="Opacity" value={1.5} min={0} max={1} onChange={onChange} />)
    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Opacity" })

    fireEvent.focus(input)
    fireEvent.blur(input)
    expect(onChange).not.toHaveBeenCalled()
    expect(input.value).toBe("1.5")

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: "0.8" } })
    expect(onChange).toHaveBeenCalledWith(0.8)
  })

  it("rolls back invalid out-of-range value on blur in InputNumber", () => {
    const onChange = vi.fn()
    render(<InputNumber aria-label="Width" value={5} min={0} max={10} onChange={onChange} />)
    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Width" })

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: "99" } })
    expect(input.value).toBe("99")

    fireEvent.blur(input)
    expect(input.value).toBe("5")
    expect(onChange).not.toHaveBeenCalled()
  })
})
