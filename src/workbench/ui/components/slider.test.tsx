// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { Slider } from "./slider"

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

describe("Slider", () => {
  it("renders a single thumb for Base UI scalar value and defaultValue", () => {
    const controlled = render(<Slider aria-label="Scalar slider" value={50} />)
    expect(controlled.container.querySelectorAll('[data-slot="slider-thumb"]')).toHaveLength(1)
    cleanup()

    const withDefault = render(<Slider aria-label="Default scalar slider" defaultValue={25} />)
    expect(withDefault.container.querySelectorAll('[data-slot="slider-thumb"]')).toHaveLength(1)
    cleanup()

    const uncontrolled = render(<Slider aria-label="Uncontrolled slider" />)
    expect(uncontrolled.container.querySelectorAll('[data-slot="slider-thumb"]')).toHaveLength(1)
  })

  it("renders two thumbs for range array values", () => {
    const { container } = render(<Slider aria-label="Range slider" value={[20, 80]} />)
    expect(container.querySelectorAll('[data-slot="slider-thumb"]')).toHaveLength(2)
  })
})
