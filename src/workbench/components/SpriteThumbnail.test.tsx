// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import SpriteThumbnail from "./SpriteThumbnail"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it("isolates sprite pixels before scaling and clears them when switching icons", () => {
  const drawImage = vi.fn()
  const clearRect = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    { drawImage, clearRect } as unknown as CanvasRenderingContext2D,
  )
  const images: HTMLImageElement[] = []
  vi.stubGlobal("Image", class {
    constructor() {
      const image = document.createElement("img")
      images.push(image)
      return image
    }
  })
  const peak = { image: "atlas.png", x: 169, y: 0, width: 20, height: 20 }
  const view = render(<SpriteThumbnail preview={peak} />)
  images[0].dispatchEvent(new Event("load"))
  expect(drawImage).toHaveBeenCalledWith(images[0], 169, 0, 20, 20, 0, 0, 20, 20)
  view.rerender(<SpriteThumbnail preview={{ ...peak, x: 189, width: 12 }} />)
  expect(clearRect).toHaveBeenCalledWith(0, 0, 20, 20)
  expect(images).toHaveLength(1)
  expect(drawImage).toHaveBeenCalledTimes(2)
  expect(drawImage).toHaveBeenLastCalledWith(images[0], 189, 0, 12, 20, 0, 0, 12, 20)
})

it("shares a pending atlas and detaches stale crops on replacement and unmount", async () => {
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    { drawImage, clearRect: vi.fn() } as unknown as CanvasRenderingContext2D,
  )
  const images: HTMLImageElement[] = []
  vi.stubGlobal("Image", class {
    constructor() {
      const image = document.createElement("img")
      images.push(image)
      return image
    }
  })
  const pin = { image: "pin.png", x: 0, y: 0, width: 16, height: 16 }
  const view = render(<><SpriteThumbnail preview={pin} /><SpriteThumbnail preview={pin} /></>)
  expect(images).toHaveLength(1)
  view.rerender(<><SpriteThumbnail preview={{ ...pin, image: "new.png" }} /></>)
  images[0].dispatchEvent(new Event("load"))
  expect(drawImage).not.toHaveBeenCalled()
  images[1].dispatchEvent(new Event("load"))
  expect(drawImage).toHaveBeenCalledTimes(1)
  view.unmount()
  await Promise.resolve()
  render(<SpriteThumbnail preview={pin} />)
  expect(images).toHaveLength(3)
})
