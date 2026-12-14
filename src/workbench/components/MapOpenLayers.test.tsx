// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { StyleSpecification } from "maplibre-gl"
import type { Map as OpenLayersMap } from "ol"
import { apply } from "ol-mapbox-style"
import { fromLonLat } from "ol/proj"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import i18n from "../i18n"
import MapOpenLayers from "./MapOpenLayers"

const { maps } = vi.hoisted(() => ({ maps: [] as OpenLayersMap[] }))

vi.mock("ol", async (importOriginal) => {
  const ol = await importOriginal<typeof import("ol")>()
  return {
    ...ol,
    Map: class extends ol.Map {
      constructor(options: ConstructorParameters<typeof ol.Map>[0]) {
        super(options)
        maps.push(this)
      }
    },
  }
})

vi.mock("ol-mapbox-style", { spy: true })
const applyStyle = vi.mocked(apply)

const style = (name: string): StyleSpecification => ({
  version: 8,
  name,
  sources: {},
  layers: [{ id: name, type: "background" }],
})

function fixture(initial = style("original")) {
  const props = {
    mapStyle: initial,
    onChange: vi.fn(),
    onLayerSelect: vi.fn(),
    debugToolbox: false,
    onMapLoaded: vi.fn(),
    onMapRemoved: vi.fn(),
    replaceAccessTokens: (input: StyleSpecification) => input,
  }
  const view = render(<MapOpenLayers {...props} />)
  return {
    ...view,
    props,
    change: (mapStyle: StyleSpecification) => view.rerender(<MapOpenLayers {...props} mapStyle={mapStyle} />),
  }
}

function tickThrottle() {
  act(() => vi.advanceTimersByTime(200))
}

beforeEach(async () => {
  await i18n.changeLanguage("en")
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] })
  maps.length = 0
})

afterEach(() => {
  cleanup()
  applyStyle.mockReset()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("keeps the last successful layer group on rejection and lets the user retry", async () => {
  let fail = false
  applyStyle.mockImplementation((target, document) => {
    const name = (document as StyleSpecification).name
    if (fail) {
      const rejected = Promise.reject(new Error("Source could not be loaded"))
      void rejected.catch(() => {})
      return rejected
    }
    if (typeof target === "string" || target instanceof HTMLElement)
      throw new Error("Expected a map or layer group")
    const group = "getLayerGroup" in target ? target.getLayerGroup() : target
    group.set("testStyle", name)
    return Promise.resolve(group)
  })

  const view = fixture()
  await act(async () => {})
  const map = maps[0]
  expect(map.getLayerGroup().get("testStyle")).toBe("original")

  fail = true
  view.change(style("updated"))
  tickThrottle()
  await act(async () => {})
  expect(screen.getByRole("alert").textContent).toContain("Source could not be loaded")
  expect(map.getLayerGroup().get("testStyle")).toBe("original")

  fail = false
  fireEvent.click(screen.getByRole("button", { name: "Retry" }))
  tickThrottle()
  await act(async () => {})
  expect(screen.queryByRole("alert")).toBeNull()
  expect(map.getLayerGroup().get("testStyle")).toBe("updated")
})

it("cannot commit a superseded style while the newer request is still throttled, or after disposal", async () => {
  const completions: Array<() => void> = []
  applyStyle.mockImplementation((target, document) => {
    if (typeof target === "string" || target instanceof HTMLElement)
      throw new Error("Expected a map or layer group")
    const group = "getLayerGroup" in target ? target.getLayerGroup() : target
    return new Promise((resolve) => {
      completions.push(() => {
        group.set("testStyle", (document as StyleSpecification).name)
        resolve(group)
      })
    })
  })

  const view = fixture()
  const map = maps[0]
  const original = map.getLayerGroup()
  view.change(style("second"))
  await act(async () => completions[0]())
  expect(map.getLayerGroup()).toBe(original)
  expect(map.getLayerGroup().get("testStyle")).toBeUndefined()

  tickThrottle()
  await act(async () => completions[1]())
  expect(map.getLayerGroup().get("testStyle")).toBe("second")

  view.change(style("third"))
  tickThrottle()
  const second = map.getLayerGroup()
  view.unmount()
  await act(async () => completions[2]())
  expect(map.getLayerGroup()).toBe(second)
  expect(view.props.onMapRemoved).toHaveBeenCalledWith(view.props.onMapLoaded.mock.lastCall?.[0])
})

it("reopens the stored camera, keeps user navigation across paint edits, and supports empty styles", async () => {
  applyStyle.mockImplementation((target) => Promise.resolve(target as ReturnType<OpenLayersMap["getLayerGroup"]>))
  const initial = { ...style("map"), center: [127, 32] as [number, number], zoom: 5, bearing: 25 }
  const view = fixture(initial)
  await act(async () => {})
  const map = maps[0]
  const binding = view.props.onMapLoaded.mock.lastCall?.[0]
  expect(map.getView().getZoom()).toBe(5)
  expect(binding.getCamera().center[0]).toBeCloseTo(127)
  expect(binding.getCamera().center[1]).toBeCloseTo(32)
  expect(binding.getCamera().bearing).toBeCloseTo(25)

  map.getView().setCenter(fromLonLat([150, 35]))
  map.getView().setZoom(7)
  view.change({ ...initial, layers: [], center: [127, 32] })
  tickThrottle()
  await act(async () => {})
  expect(applyStyle).toHaveBeenCalledTimes(1)
  expect(map.getLayers().getLength()).toBe(0)
  expect(binding.getCamera().center[0]).toBeCloseTo(150)
  expect(binding.getCamera().zoom).toBe(7)

  view.change({ ...initial, center: [120, 30], zoom: 12 })
  expect(binding.getCamera().center[0]).toBeCloseTo(120)
  expect(binding.getCamera().zoom).toBe(12)
})

it("converts a non-empty style with the installed OL adapter and applies an empty style afterward", async () => {
  const { apply: realApply } = await vi.importActual<typeof import("ol-mapbox-style")>("ol-mapbox-style")
  applyStyle.mockImplementation(realApply)
  const initial = style("background")
  const view = fixture(initial)
  await act(async () => {})
  const map = maps[0]
  expect(map.getLayers().getLength()).toBe(1)
  expect(map.getLayerGroup().get("mapbox-style")).toEqual(initial)

  view.change({ ...initial, layers: [] })
  tickThrottle()
  await act(async () => {})
  expect(map.getLayers().getLength()).toBe(0)
  expect(screen.queryByRole("alert")).toBeNull()
})
