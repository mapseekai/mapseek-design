// @vitest-environment jsdom
import type { ComponentType } from "react"
import { cleanup, fireEvent, render } from "@testing-library/react"
import type { LayerSpecification } from "maplibre-gl"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import LayerList from "./LayerList"

const { t } = vi.hoisted(() => ({
  t: (key: string, params?: Record<string, unknown>) =>
    params ? key.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params[k] ?? "")) : key,
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t, i18n: { dir: () => "ltr" } }),
  withTranslation:
    () =>
    <P extends object>(Component: ComponentType<P & { t: (key: string, params?: Record<string, unknown>) => string }>) =>
    (props: P) => <Component {...props} t={t} />,
}))

describe("LayerList selected item scroll and IntersectionObserver cleanup", () => {
  const observe = vi.fn()
  const unobserve = vi.fn()
  const disconnect = vi.fn()
  let lastCallback: IntersectionObserverCallback | null = null

  beforeEach(() => {
    observe.mockClear()
    unobserve.mockClear()
    disconnect.mockClear()
    lastCallback = null

    globalThis.IntersectionObserver = class {
      constructor(callback: IntersectionObserverCallback) {
        lastCallback = callback
      }
      observe = observe
      unobserve = unobserve
      disconnect = disconnect
      takeRecords = () => []
      root = null
      rootMargin = ""
      thresholds = []
    } as unknown as typeof IntersectionObserver

    Element.prototype.scrollIntoView = vi.fn()
  })

  afterEach(cleanup)

  it("confirms before deleting the whole folder, preserving interleaved layers", async () => {
    const layers = ["park_outline", "road", "park_fill", "river"].map(id => ({
      id, type: "background" as const,
    }))
    const change = vi.fn()
    const view = render(
      <LayerList onLayerFile={vi.fn()} layers={layers} metadata={{ "mapseek:layer-folders": [
        { name: "公园", ids: ["park_outline", "park_fill"], position: 1 },
      ] }} selectedLayerIndex={-1} onLayersChange={change} onLayerSelect={vi.fn()}
        onLayerCopy={vi.fn()} onLayerVisibilityToggle={vi.fn()} onMoveLayer={vi.fn()}
        sources={{}} errors={[]} />,
    )
    const open = async () => {
      fireEvent.click(view.getByRole("button", { name: "More group actions" }))
      fireEvent.click(await view.findByText("Delete folder"))
      await view.findByText("All 2 layers inside it will also be deleted.")
    }
    await open()
    fireEvent.click(view.getByText("Cancel"))
    expect(change).not.toHaveBeenCalled()
    await open()
    fireEvent.click(view.getByText("Confirm delete"))
    expect(change).toHaveBeenCalledTimes(1)
    expect(change).toHaveBeenCalledWith([layers[1], layers[3]], [])
  })

  it.each(["hover", "focus"])("shows the layer type on %s and keeps filtering clickable", async (interaction) => {
    const view = render(
      <LayerList
        layers={[{ id: "base", type: "background" }, { id: "water", type: "fill", source: "test" }]}
        selectedLayerIndex={-1}
        onLayerFile={vi.fn()}
        onLayersChange={vi.fn()}
        onLayerSelect={vi.fn()}
        onLayerCopy={vi.fn()}
        onLayerVisibilityToggle={vi.fn()}
        onMoveLayer={vi.fn()}
        sources={{}}
        errors={[]}
      />,
    )
    const fill = view.getByRole("button", { name: "Fill" })
    expect(fill.hasAttribute("title")).toBe(false)
    if (interaction === "hover") {
      fireEvent.pointerEnter(fill, { pointerType: "mouse" })
      fireEvent.mouseEnter(fill)
      fireEvent.mouseMove(fill)
    } else {
      fireEvent.focus(fill)
    }
    expect(await view.findByText("Fill", { selector: "[data-slot=tooltip-content]" })).toBeTruthy()
    fireEvent.click(fill)
    expect(fill.getAttribute("aria-pressed")).toBe("true")
    expect(view.queryByText("base")).toBeNull()
    fireEvent.click(fill)
    expect(view.getByText("base")).toBeTruthy()
  })

  it("shows layers without a color filter", () => {
    const onLayerSelect = vi.fn()
    const view = render(
      <LayerList
        onLayerFile={vi.fn()}
        layers={[
          { id: "base", metadata: { name: "底图名称" }, type: "background", paint: { "background-color": "#ffffff" } },
          { id: "water", type: "fill", source: "test", paint: { "fill-color": "#0A7FB2" } },
          { id: "shore", type: "line", source: "test", paint: { "line-color": "#0a7fb2" } },
          { id: "outline", type: "line", source: "test", paint: { "line-color": "#0a7fb2cc" } },
        ]}
        selectedLayerIndex={0}
        onLayersChange={vi.fn()}
        onLayerSelect={onLayerSelect}
        onLayerCopy={vi.fn()}
        onLayerVisibilityToggle={vi.fn()}
        onMoveLayer={vi.fn()}
        sources={{}}
        errors={[]}
      />,
    )
    expect(view.queryByRole("group", { name: "Filter layers by color" })).toBeNull()
    expect(view.queryByRole("button", { name: /Layers using/ })).toBeNull()
    const order = () => Array.from(view.container.querySelectorAll("li[data-wd-key^='layer-list-item:']"),
      item => item.getAttribute("data-wd-key")?.split(":")[1])
    expect(order()).toEqual(["outline", "shore", "water", "base"])
    expect(view.queryByText("Water")).toBeNull()
    expect(view.queryByText("底图名称")).toBeNull()
    expect(view.getByText("water").title).toBe("water")
    fireEvent.click(view.getByText("outline"))
    expect(onLayerSelect).toHaveBeenLastCalledWith(3)
    fireEvent.change(view.getByRole("textbox", { name: "Search layers" }), { target: { value: "line" } })
    expect(order()).toEqual(["outline", "shore"])
    fireEvent.click(view.getByText("shore"))
    expect(onLayerSelect).toHaveBeenLastCalledWith(2)
    const input = view.getByRole("textbox", { name: "Search layers" })
    for (const value of ["w", "wa", " Water "]) fireEvent.change(input, { target: { value } })
    expect(order()).toEqual(["water"])
    expect(view.getByText("1 / 4")).toBeTruthy()
    fireEvent.click(view.getByRole("button", { name: "Clear search" }))
    expect(order()).toEqual(["outline", "shore", "water", "base"])
    expect(view.getByText("4")).toBeTruthy()
  })

  it("matches source names and translated source layers without changing layer indices", () => {
    const onLayerSelect = vi.fn()
    const view = render(
      <LayerList
        onLayerFile={vi.fn()}
        layers={[
          { id: "background", type: "background" },
          { id: "highway-primary", type: "line", source: "openmaptiles", "source-layer": "transportation" },
        ]}
        selectedLayerIndex={0}
        onLayersChange={vi.fn()}
        onLayerSelect={onLayerSelect}
        onLayerCopy={vi.fn()}
        onLayerVisibilityToggle={vi.fn()}
        onMoveLayer={vi.fn()}
        sources={{}}
        errors={[]}
      />,
    )
    const search = view.getByRole("textbox", { name: "Search layers" })
    for (const term of ["Traffic", "Primary road", "openmaptiles", "transportation"]) {
      fireEvent.change(search, { target: { value: term } })
      expect(view.queryByText("background")).toBeNull()
      fireEvent.click(view.getByText("highway-primary"))
      expect(onLayerSelect).toHaveBeenLastCalledWith(1)
    }
  })

  it("keeps row renders stable and shows the latest folders in the shared menu", async () => {
    const readColor = vi.fn(() => "red")
    const a = { id: "a", type: "background" as const, paint: { get "background-color"() { return readColor() } } }
    const b = { id: "b", type: "background" as const }
    const props = {
      selectedLayerIndex: -1, onLayerFile: vi.fn(), onLayersChange: vi.fn(), onLayerSelect: vi.fn(),
      onLayerCopy: vi.fn(), onLayerVisibilityToggle: vi.fn(), onMoveLayer: vi.fn(), sources: {}, errors: [],
    }
    const view = render(<LayerList {...props} layers={[a, b]} />)
    expect(readColor).toHaveBeenCalled()
    readColor.mockClear()
    view.rerender(<LayerList {...props} layers={[a, { ...b, paint: { "background-color": "blue" } }]} />)
    expect(readColor).not.toHaveBeenCalled()
    view.rerender(<LayerList {...props} layers={[a, b]}
      metadata={{ "mapseek:layer-folders": [{ name: "New", ids: [], position: 2 }] }} />)
    expect(readColor).not.toHaveBeenCalled()
    const trigger = view.container.querySelector('[data-wd-key="layer-list-item:a:more"]')
    if (!trigger) throw Error("Missing layer menu")
    fireEvent.click(trigger)
    expect(await view.findByText("Move to group")).toBeTruthy()
    fireEvent.click(view.getByText("Duplicate layer"))
    expect(props.onLayerCopy).toHaveBeenCalledExactlyOnceWith(0)
  })

  it("targets the current layer after collapsing a group and reordering interleaved rows", async () => {
    const layers = Array.from({ length: 120 }, (_, i) => ({ id: "layer-" + i, type: "background" as const }))
    const props = {
      selectedLayerIndex: 119, onLayerFile: vi.fn(), onLayersChange: vi.fn(), onLayerSelect: vi.fn(),
      onLayerCopy: vi.fn(), onLayerDestroy: vi.fn(), onLayerVisibilityToggle: vi.fn(), onMoveLayer: vi.fn(),
      sources: {}, errors: [],
      metadata: { "mapseek:layer-folders": [
        { name: "Odd", ids: layers.filter((_, i) => i % 2).map(l => l.id), position: 1 },
      ] },
    }
    const view = render(<LayerList {...props} layers={layers} />)
    fireEvent.click(view.getByText("Odd"))
    expect(view.queryByText("layer-119")).toBeNull()
    fireEvent.contextMenu(view.getByText("layer-118"))
    await view.findByText("Delete layer")
    const reordered = [...layers.slice(1), layers[0]]
    view.rerender(<LayerList {...props} layers={reordered} selectedLayerIndex={118} />)
    fireEvent.click(view.getByText("Delete layer"))
    expect(props.onLayerDestroy).toHaveBeenCalledExactlyOnceWith(117)
    expect(props.onLayersChange).not.toHaveBeenCalled()
    expect(props.onLayerSelect).not.toHaveBeenCalled()
  })

  it("does not scroll to the bottom when the initial style replaces an empty list", () => {
    const props = {
      selectedLayerIndex: 0, onLayerFile: vi.fn(), onLayersChange: vi.fn(), onLayerSelect: vi.fn(),
      onLayerCopy: vi.fn(), onLayerVisibilityToggle: vi.fn(), onMoveLayer: vi.fn(), sources: {}, errors: [],
    }
    const view = render(<LayerList {...props} layers={[]} />)
    const layers = Array.from({ length: 100 }, (_, i) => ({ id: `row-${i}`, type: "background" as const }))
    view.rerender(<LayerList {...props} layers={layers} />)
    expect(observe).not.toHaveBeenCalled()
    view.rerender(<LayerList {...props} layers={layers} selectedLayerIndex={1} />)
    expect(observe).toHaveBeenCalledWith(view.getByText("row-1").closest("li"))
  })

  it("windows long lists while retaining distant selections, focus neighbors and folder edges", () => {
    const layers = Array.from({ length: 384 }, (_, i) => ({ id: `row-${i}`, type: "background" as const }))
    const props = {
      layers, selectedLayerIndex: 99, onLayerFile: vi.fn(), onLayersChange: vi.fn(), onLayerSelect: vi.fn(),
      onLayerCopy: vi.fn(), onLayerVisibilityToggle: vi.fn(), onMoveLayer: vi.fn(), sources: {}, errors: [],
      metadata: { "mapseek:layer-folders": [{ name: "Group", ids: layers.slice(50, 350).map(l => l.id), position: 50 }] },
    }
    const view = render(<LayerList {...props} />)
    const nav = view.getByRole("navigation")
    const count = () => nav.querySelectorAll("li[data-layer-id]").length
    expect(count()).toBeLessThan(40)
    expect(observe).toHaveBeenCalledWith(view.getByText("row-99").closest("li"))
    expect(view.queryByText("row-200")).toBeNull()
    fireEvent.focus(view.getByText("row-381"))
    fireEvent.scroll(nav, { target: { scrollTop: 6000 } })
    expect(count()).toBeLessThan(40)
    expect(view.getByText("row-380")).toBeTruthy()
    expect(view.getByText("Group")).toBeTruthy()
    expect(view.getByText("row-50")).toBeTruthy()
    fireEvent.click(view.getByText("row-200"))
    expect(props.onLayerSelect).toHaveBeenCalledWith(200)

    const search = view.getByRole("textbox", { name: "Search layers" })
    fireEvent.change(search, { target: { value: "row-125" } })
    expect(count()).toBe(1)
    expect(view.queryByText("Group")).toBeNull()
    fireEvent.click(view.getByText("row-125"))
    expect(props.onLayerSelect).toHaveBeenLastCalledWith(125)
    fireEvent.change(search, { target: { value: "" } })
    view.rerender(<LayerList {...props} selectedLayerIndex={120} />)
    expect(observe).toHaveBeenLastCalledWith(view.getByText("row-120").closest("li"))

    const folders = layers.map(({ id }, position) => ({ name: `folder-${position}`, ids: [id], position }))
    view.rerender(<LayerList {...props} metadata={{ "mapseek:layer-folders": folders }} />)
    expect(nav.querySelectorAll("li[data-group-name]").length).toBeLessThan(30)
    expect(view.getByText("folder-99")).toBeTruthy()
  })

  it("preserves explicit collapse until another member is selected, then reveals that member", () => {
    const layers = Array.from({ length: 140 }, (_, i) => ({ id: `item-${i}`, type: "background" as const }))
    const props = {
      layers, selectedLayerIndex: 72, onLayerFile: vi.fn(), onLayersChange: vi.fn(), onLayerSelect: vi.fn(),
      onLayerCopy: vi.fn(), onLayerVisibilityToggle: vi.fn(), onMoveLayer: vi.fn(), sources: {}, errors: [],
      metadata: { "mapseek:layer-folders": [{ name: "Group", ids: layers.map(l => l.id), position: 0 }] },
    }
    const view = render(<LayerList {...props} />)
    fireEvent.click(view.getByText("Group"))
    view.rerender(<LayerList {...props} errors={[]} />)
    expect(view.queryByText("item-72")).toBeNull()
    view.rerender(<LayerList {...props} selectedLayerIndex={40} />)
    const selected = view.getByText("item-40").closest("li")
    expect(selected?.querySelector('button[aria-current="true"]')).toBeTruthy()
    expect(selected?.getAttribute("aria-setsize")).toBe("141")
    expect(selected?.getAttribute("aria-posinset")).toBe("101")
    expect(observe).toHaveBeenLastCalledWith(selected)
    lastCallback?.([{ intersectionRatio: 0 } as IntersectionObserverEntry], {} as IntersectionObserver)
    expect(selected?.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" })

    view.rerender(<LayerList {...props} metadata={{ "mapseek:layer-folders": [] }} />)
    fireEvent.click(view.getByRole("button", { name: "New group" }))
    const input = view.getByRole("textbox", { name: "Group name" })
    expect(document.activeElement).toBe(input)
    fireEvent.scroll(view.getByRole("navigation"), { target: { scrollTop: 3000 } })
    expect(input.closest("li")?.getAttribute("aria-posinset")).toBe("1")
    expect(view.getByText("item-139")).toBeTruthy()
  })

  it("observes the native li element, scrolls when clipped, and disconnects on cleanup", () => {
    const layers: LayerSpecification[] = [
      { id: "layer-a", type: "background" },
      { id: "layer-b", type: "background" },
    ]
    const view = render(
      <LayerList
        onLayerFile={vi.fn()}
        layers={layers}
        selectedLayerIndex={0}
        onLayersChange={() => {}}
        onLayerSelect={() => {}}
        onLayerCopy={() => {}}
        onLayerVisibilityToggle={() => {}}
        onMoveLayer={() => {}}
        sources={{}}
        errors={[]}
      />,
    )

    expect(observe).toHaveBeenCalledTimes(1)
    const target = observe.mock.calls[0][0] as HTMLElement
    expect(target.tagName).toBe("LI")

    lastCallback?.(
      [{ intersectionRatio: 0.5, target } as unknown as IntersectionObserverEntry],
      {} as IntersectionObserver,
    )
    expect(target.scrollIntoView).toHaveBeenCalledTimes(1)

    view.rerender(
      <LayerList
        onLayerFile={vi.fn()}
        layers={layers}
        selectedLayerIndex={1}
        onLayersChange={() => {}}
        onLayerSelect={() => {}}
        onLayerCopy={() => {}}
        onLayerVisibilityToggle={() => {}}
        onMoveLayer={() => {}}
        sources={{}}
        errors={[]}
      />,
    )
    expect(disconnect).toHaveBeenCalledTimes(1)

    view.unmount()
    expect(disconnect).toHaveBeenCalledTimes(2)
  })
})
