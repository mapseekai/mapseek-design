// @vitest-environment jsdom
import type { ComponentType } from "react"
import { cleanup, fireEvent, render } from "@testing-library/react"
import type { LayerSpecification } from "maplibre-gl"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import LayerList from "./LayerList"

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { dir: () => "ltr" } }),
  withTranslation:
    () =>
    <P extends object>(Component: ComponentType<P & { t: (key: string) => string }>) =>
    (props: P) => <Component {...props} t={(key: string) => key} />,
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
      fireEvent.click(view.getByRole("button", { name: "更多分组操作" }))
      fireEvent.click(await view.findByText("删除文件夹"))
      await view.findByText("其中的 2 个图层也会全部删除。")
    }
    await open()
    fireEvent.click(view.getByText("取消"))
    expect(change).not.toHaveBeenCalled()
    await open()
    fireEvent.click(view.getByText("确认删除"))
    expect(change).toHaveBeenCalledTimes(1)
    expect(change).toHaveBeenCalledWith([layers[1], layers[3]], [])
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
    expect(view.queryByText("水体")).toBeNull()
    expect(view.queryByText("底图名称")).toBeNull()
    expect(view.getByText("water").title).toBe("water")
    fireEvent.click(view.getByText("outline"))
    expect(onLayerSelect).toHaveBeenLastCalledWith(3)
    fireEvent.change(view.getByRole("textbox", { name: "Search layers" }), { target: { value: "line" } })
    expect(order()).toEqual(["outline", "shore"])
    fireEvent.click(view.getByText("shore"))
    expect(onLayerSelect).toHaveBeenLastCalledWith(2)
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
    for (const term of ["交通", "主干道", "openmaptiles", "transportation"]) {
      fireEvent.change(search, { target: { value: term } })
      expect(view.queryByText("background")).toBeNull()
      fireEvent.click(view.getByText("highway-primary"))
      expect(onLayerSelect).toHaveBeenLastCalledWith(1)
    }
  })

  it("skips unchanged row renders on paint edits, and refreshes changed folder names", () => {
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
    expect(readColor).toHaveBeenCalled()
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
