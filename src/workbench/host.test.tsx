// @vitest-environment jsdom
import { act, waitFor } from "@testing-library/react"
import { expect, expectTypeOf, it, vi } from "vitest"
import { mountDesignWorkbench, type WorkbenchHost } from "./index"
import { MAX_IMAGES, readMapImage, type MapImage } from "./lib/ai-map-runtime"
import { useEditorUiStore } from "./lib/store/editor-ui-store"

vi.mock("./components/MapMaplibreGl", () => ({ default: () => null }))

// Muse imports the image type and attachment limit from this subpath.
it("exposes the AI attachment contract used by Muse", () => {
  expect(MAX_IMAGES).toBeGreaterThan(0)
  expectTypeOf<Awaited<ReturnType<typeof readMapImage>>>().toEqualTypeOf<MapImage>()
})

it("mounts with host storage and map, saves through the host and releases the store", async () => {
  const container = document.createElement("div")
  document.body.append(container)
  const style = { version: 8 as const, id: "muse", sources: {}, layers: [] }
  const store = { save: vi.fn(), dispose: vi.fn(), getLatestStyle: async () => style }
  const host: WorkbenchHost = {
    toolsLabel: "Muse",
    createStore: vi.fn(async (changed, _confirm, initial) => {
      expect(initial).toBe(style)
      changed(style, { initialLoad: true, save: false })
      return store
    }),
    save: vi.fn(async () => {}),
    saved: vi.fn(),
    request: url => ({ url }),
    fonts: async () => undefined,
    MapView: () => <div data-host-map="" />,
    actions: editor => <button type="button" onClick={editor.handleSaveStyle}>Host save</button>,
    resources: (_, panel) => panel,
    assistant: () => <div />,
    loadError: () => <div />,
  }
  let unmount: (() => void) | undefined
  try {
    await act(async () => { unmount = mountDesignWorkbench(container, style, host) })
    await waitFor(() => expect(container.querySelector("[data-host-map]")).toBeTruthy())
    expect(container.hasAttribute("data-workbench-root")).toBe(true)
    const save = Array.from(container.querySelectorAll("button")).find(b => b.textContent === "Host save")
    expect(save).toBeDefined()
    await act(async () => { save?.click() })
    expect(host.save).toHaveBeenCalledWith(expect.objectContaining({ id: "muse" }), null)
    expect(host.saved).toHaveBeenCalledOnce()
    expect(store.save).not.toHaveBeenCalled()
  } finally {
    act(() => unmount?.())
    container.remove()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  }
  expect(store.dispose).toHaveBeenCalledOnce()
  expect(container.hasAttribute("data-workbench-root")).toBe(false)
})
