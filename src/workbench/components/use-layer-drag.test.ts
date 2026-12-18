// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { useLayerDrag } from "./use-layer-drag"

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(document, "elementFromPoint")
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function setup(id: string | number) {
  const panel = document.createElement("aside")
  panel.dataset.wdKey = "layer-list"
  panel.innerHTML = `<ul>
    <li data-group-name="roads" data-position="1"></li>
    <li data-layer-id="a" data-folder="roads"></li>
    <li data-group-name="water" data-position="0"></li>
    <li data-layer-id="b" data-folder="water"></li>
    <li data-layer-id="c" data-folder="water"></li>
  </ul>`
  const rows = panel.querySelectorAll("li")
  const pick = vi.fn(() => rows[3])
  Object.defineProperty(panel.ownerDocument, "elementFromPoint", { value: pick, configurable: true })
  vi.spyOn(rows[3], "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 200, 32))
  let tick = () => {}
  vi.stubGlobal("requestAnimationFrame", vi.fn(cb => { tick = cb; return 1 }))
  vi.stubGlobal("cancelAnimationFrame", vi.fn())
  const commit = vi.fn()
  const { result } = renderHook(() => useLayerDrag(commit))
  const position = { current: { x: 12, y: 101 } }
  const operation = { source: { element: rows[0], id, data: { folder: "roads" } }, position }
  const { onDragStart, onDragMove, onDragEnd } = result.current
  if (!onDragStart || !onDragMove || !onDragEnd) throw new Error("Missing drag handlers")
  onDragStart({ operation } as never, {} as never)
  const move = (y: number) => {
    position.current = { x: 12, y }
    onDragMove({ to: position.current } as never, {} as never)
  }
  const end = (canceled = false) => onDragEnd({ operation, canceled } as never, {} as never)
  return { rows, pick, move, end, frame: () => tick(), commit }
}

it("batches pointer moves and commits the final edge only once", () => {
  const { rows, pick, move, frame, commit, end } = setup("a")
  move(125)
  move(105)
  frame()
  expect(pick).toHaveBeenCalledTimes(1)
  expect(rows[3].dataset.drop).toBe("above")
  expect(commit).not.toHaveBeenCalled()
  move(126)
  end()
  expect(commit).toHaveBeenCalledWith(expect.objectContaining({ target: "b", above: false }))
  expect(rows[3].dataset.drop).toBeUndefined()
})

it("marks the bottom of the entire destination folder and cleans up on cancel", () => {
  const { rows, frame, end, commit } = setup(-2)
  frame()
  expect(rows[4].dataset.drop).toBe("below")
  end(true)
  expect(rows[4].dataset.drop).toBeUndefined()
  expect(commit).not.toHaveBeenCalled()
})

it("moves a layer outside its folder at the header or the last child's edge", () => {
  const { rows, pick, move, frame, end, commit } = setup("a")
  vi.spyOn(rows[0], "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 32))
  vi.spyOn(rows[1], "getBoundingClientRect").mockReturnValue(new DOMRect(0, 33, 200, 32))
  pick.mockReturnValue(rows[0])
  move(16)
  frame()
  expect(rows[0].dataset.drop).toBe("above")
  pick.mockReturnValue(rows[1])
  move(62)
  frame()
  expect(rows[0].dataset.drop).toBeUndefined()
  expect(rows[1].dataset.drop).toBe("below")
  end()
  expect(commit).toHaveBeenCalledWith(expect.objectContaining({ target: -2, edge: "below" }))
})

it("distinguishes a folder boundary from dropping inside another folder", () => {
  const { rows, pick, move, frame, end, commit } = setup("a")
  vi.spyOn(rows[2], "getBoundingClientRect").mockReturnValue(new DOMRect(0, 67, 200, 32))
  pick.mockReturnValue(rows[2])
  move(70)
  frame()
  expect(rows[2].dataset.drop).toBe("above")
  move(83)
  end()
  expect(commit).toHaveBeenCalledWith(expect.objectContaining({ target: -1, edge: "inside" }))
})

it("switches from nested to root insertion at the same bottom edge", () => {
  const { rows, pick, move, frame, end, commit } = setup("a")
  vi.spyOn(rows[4], "getBoundingClientRect").mockReturnValue(new DOMRect(0, 133, 200, 32))
  pick.mockReturnValue(rows[4])
  move(151)
  frame()
  expect(rows[4].dataset.drop).toBe("below")
  expect(rows[4].dataset.rootDrop).toBeUndefined()
  move(163)
  frame()
  expect(rows[4].dataset.rootDrop).toBe("")
  end()
  expect(commit).toHaveBeenCalledWith(expect.objectContaining({ target: -1, edge: "below" }))
  expect(rows[4].dataset.rootDrop).toBeUndefined()
})

it("refreshes group boundaries when autoscroll mounts a new folder", async () => {
  const { rows, pick, frame, end, commit } = setup(-2)
  frame()
  const list = rows[0].parentElement
  if (!list) throw new Error("Missing list")
  list.insertAdjacentHTML("beforeend", '<li data-group-name="land" data-position="3"></li><li data-layer-id="d" data-folder="land"></li>')
  pick.mockReturnValue(list.lastElementChild as HTMLLIElement)
  await Promise.resolve()
  frame()
  expect(rows[4].dataset.drop).toBeUndefined()
  expect(list.querySelector<HTMLElement>('[data-group-name="land"]')?.dataset.drop).toBe("above")
  end()
  expect(commit).toHaveBeenCalledWith(expect.objectContaining({ target: -4, edge: "above" }))
})
