// @vitest-environment jsdom
import { useRef, useState } from "react"
import { afterEach, expect, it, vi } from "vitest"
import { EditorView } from "@codemirror/view"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { LayerMentionInput, layerReference, referencedLayers } from "./LayerMentionInput"

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
const layers = ["road", "rail line", 'a"b', "水体"].map((id) => ({ id, type: "background" as const }))
afterEach(cleanup)
function setup(choices = layers) {
  const onSend = vi.fn()
  function Composer() {
    const container = useRef<HTMLDivElement>(null)
    const composer = useRef<HTMLElement>(null)
    const [text, setText] = useState("")
    return (
      <div ref={container}>
        <LayerMentionInput
          value={text}
          layers={choices}
          disabled={false}
          composer={composer}
          container={container}
          onChange={setText}
          onSend={onSend}
        />
      </div>
    )
  }
  render(<Composer />)
  const input = screen.getByLabelText("Styling prompt")
  const view = EditorView.findFromDOM(input)
  if (!view) throw new Error("Editor missing")
  const fill = (text: string, anchor = text.length) => {
    act(() =>
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor } }),
    )
  }
  return { input, view, fill, onSend }
}
it("inserts at the caret, leaving the rest of the prompt and multiple exact IDs intact", () => {
  const { input, view, fill, onSend } = setup()
  fill("把@R改为绿色", 3)
  expect(screen.getAllByRole("option")).toHaveLength(2)
  fireEvent.keyDown(input, { key: "ArrowDown" })
  fireEvent.keyDown(input, { key: "Enter" })
  expect(view.state.doc.toString()).toBe("把@road 改为绿色")
  expect(view.state.selection.main.head).toBe(7)
  expect(onSend).not.toHaveBeenCalled()
  fill(view.state.doc.toString() + " 和＠rail")
  fireEvent.click(screen.getByText("rail line"))
  expect(referencedLayers(view.state.doc.toString(), layers)).toEqual(["road", "rail line"])
  expect(referencedLayers(layerReference('a"b'), layers)).toEqual(['a"b'])
  fireEvent.keyDown(input, { key: "Enter" })
  expect(onSend).toHaveBeenCalledOnce()
})
it("keeps Enter for IME and selection, dismisses on Escape, and ignores email addresses", () => {
  const { input, view, fill, onSend } = setup()
  fill("test@road")
  expect(screen.queryByRole("listbox")).toBeNull()
  fill("修改@")
  fireEvent.keyDown(input, { key: "Enter", isComposing: true })
  expect(view.state.doc.toString()).toBe("修改@")
  fireEvent.keyDown(input, { key: "Escape" })
  expect(screen.queryByRole("listbox")).toBeNull()
  fill("修改@不存在")
  fireEvent.keyDown(input, { key: "Enter" })
  expect(screen.getByRole("status").textContent).toBe("No matching layers found")
  expect(onSend).not.toHaveBeenCalled()
  expect(referencedLayers("test@road 和@水体 @水体 @missing", layers)).toEqual(["水体"])
})

it("marks only known references and navigates and removes a complete tag", () => {
  const { input, view, fill } = setup()
  fill('把@road 和@"rail line" @unknown a@road ')
  expect(Array.from(document.querySelectorAll("mark"), (m) => m.textContent)).toEqual([
    "@road",
    '@"rail line"',
  ])
  act(() => view.dispatch({ selection: { anchor: 1 } }))
  fireEvent.keyDown(input, { key: "ArrowRight" })
  expect(view.state.selection.main.head).toBe(6)
  act(() => view.dispatch({ selection: { anchor: 7 } }))
  fireEvent.keyDown(input, { key: "Backspace" })
  expect(view.state.doc.toString()).toBe('把和@"rail line" @unknown a@road ')
  expect(document.querySelectorAll("mark")).toHaveLength(1)
})

it("keeps spacing visual and preserves the prompt when removing adjacent mentions", () => {
  const { input, view, fill } = setup()
  fill("@road @水体 ")
  expect(input.querySelectorAll("mark")).toHaveLength(2)
  expect(input.textContent).toBe("@road @水体 ")
  fireEvent.keyDown(input, { key: "Backspace" })
  expect(view.state.doc.toString()).toBe("@road ")
  expect(input.querySelectorAll("mark")).toHaveLength(1)
})

it("windows long menus and keeps the active option mounted across wrapping and manual scrolling", () => {
  const choices = Array.from({ length: 384 }, (_, i) => ({ id: "图层" + i, type: "background" as const }))
  const { input, view, fill } = setup(choices)
  fill("@")
  const list = screen.getByRole("listbox")
  const active = () => {
    const selected = screen.getByRole("option", { selected: true })
    expect(input.getAttribute("aria-activedescendant")).toBe(selected.id)
    expect(selected.getAttribute("aria-setsize")).toBe("384")
    expect(screen.getAllByRole("option").length).toBeLessThan(20)
    return selected.getAttribute("aria-posinset")
  }
  expect(active()).toBe("1")
  fireEvent.keyDown(input, { key: "ArrowUp" })
  expect(active()).toBe("384")
  expect(list.scrollTop).toBeGreaterThan(12000)
  fireEvent.keyDown(input, { key: "ArrowDown" })
  expect(active()).toBe("1")
  expect(list.scrollTop).toBe(0)
  fireEvent.scroll(list, { target: { scrollTop: 3400 } })
  expect(active()).toBe("1")
  fireEvent.click(screen.getByText("图层283"))
  expect(view.state.doc.toString()).toBe("@图层283 ")
  expect(input.hasAttribute("aria-activedescendant")).toBe(false)
})
