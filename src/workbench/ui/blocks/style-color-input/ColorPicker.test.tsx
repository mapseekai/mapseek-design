// @vitest-environment jsdom
import { useState } from "react"
import "../../../i18n"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  ColorPicker,
  ColorPickerAlpha,
  ColorPickerEyeDropper,
  ColorPickerFormat,
  ColorPickerSelection,
  useColorPicker,
} from "./ColorPicker"
import { StyleColorInput } from "./StyleColorInput"

beforeEach(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("ColorPicker regression", () => {
  it("adjusts both axes of the color plane with the keyboard", () => {
    const onChange = vi.fn()
    render(<ColorPicker value="#ff0000" onChange={onChange}><ColorPickerSelection /></ColorPicker>)
    const plane = screen.getByRole("slider", { name: "Color saturation and lightness" })
    fireEvent.keyDown(plane, { key: "ArrowLeft", shiftKey: true })
    expect(plane.getAttribute("aria-valuenow")).toBe("90")
    fireEvent.keyDown(plane, { key: "ArrowDown" })
    expect(plane.getAttribute("aria-valuetext")).toContain("lightness 49%")
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it("ignores a pending native color selection after the picker closes", async () => {
    let finish!: (result: { sRGBHex: string }) => void
    const result = new Promise<{ sRGBHex: string }>(resolve => { finish = resolve })
    const open = vi.fn(() => result)
    vi.stubGlobal("EyeDropper", class { open = open })
    const onChange = vi.fn()
    const view = render(<ColorPicker onChange={onChange}><ColorPickerEyeDropper /></ColorPicker>)
    fireEvent.click(screen.getByRole("button", { name: "Pick color" }))
    expect(open).toHaveBeenCalledOnce()
    view.unmount()
    finish({ sRGBHex: "#ff0000" })
    await result
    expect(onChange).not.toHaveBeenCalled()
  })

  it("preserves black (#000000) and zero alpha without falsy fallbacks", () => {
    const blackView = render(
      <ColorPicker value="#000000">
        <ColorPickerFormat />
      </ColorPicker>,
    )
    const blackInputs = blackView.container.querySelectorAll("input")
    expect(blackInputs[0].value.toLowerCase()).toBe("#000000")
    expect(blackInputs[1].value).toBe("100")

    cleanup()

    const transparentView = render(
      <ColorPicker value="rgba(0, 0, 0, 0)">
        <ColorPickerFormat />
      </ColorPicker>,
    )
    const transparentInputs = transparentView.container.querySelectorAll("input")
    expect(transparentInputs[1].value).toBe("0")
  })

  it.each(["#000000", "#336699"])(
    "commits both opacity changes when a parent echoes the color %s",
    (initial) => {
      const onChange = vi.fn()
      function Controlled() {
        const [value, setValue] = useState(initial)
        return (
          <ColorPicker
            value={value}
            onChange={(channels, formatted) => {
              onChange(channels)
              setValue(formatted ?? initial)
            }}
          >
            <ColorPickerAlpha aria-label="Opacity" />
          </ColorPicker>
        )
      }

      render(<Controlled />)
      const slider = screen.getByRole("slider")
      fireEvent.keyDown(slider, { key: "PageDown" })
      fireEvent.keyDown(slider, { key: "PageDown" })

      expect(slider.getAttribute("aria-valuenow")).toBe("80")
      expect(onChange.mock.calls.map(([channels]) => channels[3])).toEqual([0.9, 0.8])
    },
  )

  it("tolerates partial invalid color strings without throwing", () => {
    expect(() =>
      render(
        <ColorPicker value="#12">
          <ColorPickerFormat />
        </ColorPicker>,
      ),
    ).not.toThrow()

    expect(() =>
      render(<StyleColorInput aria-label="Color" value="#12" open onTextChange={() => {}} />),
    ).not.toThrow()
  })

  it("submits one color when the pointer starts and one when it moves", () => {
    const onChange = vi.fn()
    render(
      <ColorPicker value="#000000" onChange={onChange}>
        <ColorPickerSelection data-testid="selection" />
      </ColorPicker>,
    )
    const selection = screen.getByTestId("selection")
    vi.spyOn(selection, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
      width: 100,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })

    fireEvent.pointerDown(selection, { clientX: 80, clientY: 20, pointerId: 1 })
    expect(onChange).toHaveBeenCalledTimes(1)
    fireEvent.pointerMove(window, { clientX: 40, clientY: 60, pointerId: 1 })
    fireEvent.pointerUp(window, { pointerId: 1 })
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange.mock.calls[0][1]).not.toBe(onChange.mock.calls[1][1])
  })

  it("renders 3 channel inputs + 1 alpha input in rgb/hsl modes and valid 4-arg rgba in css mode when alpha < 1", () => {
    function ModeButtons() {
      const { setMode } = useColorPicker()
      return (
        <>
          <button type="button" onClick={() => setMode("rgb")}>
            rgb
          </button>
          <button type="button" onClick={() => setMode("hsl")}>
            hsl
          </button>
          <button type="button" onClick={() => setMode("css")}>
            css
          </button>
        </>
      )
    }

    render(
      <ColorPicker value="rgba(10, 20, 30, 0.5)">
        <ModeButtons />
        <div data-testid="format-inputs">
          <ColorPickerFormat />
        </div>
      </ColorPicker>,
    )

    fireEvent.click(screen.getByRole("button", { name: "rgb" }))
    const rgbInputs = screen.getByTestId("format-inputs").querySelectorAll("input")
    expect(Array.from(rgbInputs).map((el) => el.value)).toEqual(["10", "20", "30", "50"])

    fireEvent.click(screen.getByRole("button", { name: "hsl" }))
    const hslInputs = screen.getByTestId("format-inputs").querySelectorAll("input")
    expect(hslInputs).toHaveLength(4)
    expect(hslInputs[3].value).toBe("50")

    fireEvent.click(screen.getByRole("button", { name: "css" }))
    const cssInputs = screen.getByTestId("format-inputs").querySelectorAll("input")
    expect(cssInputs).toHaveLength(1)
    expect(cssInputs[0].value).toBe("rgba(10, 20, 30, 50%)")
  })
})
