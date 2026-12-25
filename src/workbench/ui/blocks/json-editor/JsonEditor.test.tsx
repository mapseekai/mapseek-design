// @vitest-environment jsdom

import { redo, undo } from "@codemirror/commands"
import { EditorView } from "@codemirror/view"
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { waitForJsonEditor } from "../../../test/wait-for-json-editor"
import { JsonEditor } from "./JsonEditor"

afterEach(cleanup)

it("only highlights the current line and its number while editing", async () => {
  const onChange = vi.fn()
  render(<JsonEditor value={{ zoom: 12 }} fullDocument onChange={onChange} />)
  const editor = await waitForJsonEditor()
  editor.dom.style.setProperty("--json-editor-selection", "rgb(200, 240, 210)")
  const backgrounds = () => [".cm-activeLine", ".cm-lineNumbers .cm-activeLineGutter"].map((selector) => {
    const element = editor.dom.querySelector(selector)
    if (!element) throw new Error(`Missing ${selector}`)
    return getComputedStyle(element).backgroundColor
  })
  const transparent = "rgba(0, 0, 0, 0)"
  expect(backgrounds()).toEqual([transparent, transparent])
  act(() => editor.focus())
  await waitFor(() => expect(backgrounds()).toEqual(["rgb(200, 240, 210)", "rgb(200, 240, 210)"]))
  act(() => editor.contentDOM.blur())
  await waitFor(() => expect(backgrounds()).toEqual([transparent, transparent]))
  expect(onChange).not.toHaveBeenCalled()
})

it("keeps the typed text on a copied echo and preserves undo across theme changes", async () => {
  const onChange = vi.fn()
  const { rerender } = render(
    <JsonEditor value={{ n: 1 }} title="Layer" onChange={onChange} theme="dark" />,
  )
  const editor = await waitForJsonEditor()
  expect(screen.getByRole("textbox", { name: "Layer" })).toBe(editor.contentDOM)
  expect(editor.state.facet(EditorView.darkTheme)).toBe(true)
  const original = editor.state.doc.toString()
  const insert = '{ "n" : 2 }'
  act(() => {
    editor.dispatch({ changes: { from: 0, to: original.length, insert } })
  })
  rerender(<JsonEditor value={{ n: 2 }} ariaLabel="Source" onChange={onChange} theme="light" />)
  expect(screen.getByRole("textbox", { name: "Source" })).toBe(editor.contentDOM)
  expect(editor.state.facet(EditorView.darkTheme)).toBe(false)
  expect(editor.state.doc.toString()).toBe(insert)
  act(() => {
    undo(editor)
  })
  expect(editor.state.doc.toString()).toBe(original)
  act(() => {
    redo(editor)
  })
  expect(editor.state.doc.toString()).toBe(insert)
  expect(onChange.mock.calls).toEqual([[{ n: 2 }], [{ n: 1 }], [{ n: 2 }]])
})

it("defers external replacements until blur and ignores stale echoes, even for long documents", async () => {
  const onChange = vi.fn()
  const field = (value: unknown) => <JsonEditor value={value} onChange={onChange} fullDocument />
  const { rerender } = render(field({}))
  const editor = await waitForJsonEditor()
  const draft = { name: "a".repeat(18000) }
  const insert = JSON.stringify(draft)
  act(() => {
    editor.focus()
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert } })
  })
  const external = { center: [15, 60] }
  rerender(field(external))
  rerender(field({ ...draft }))
  expect(editor.state.doc.toString()).toBe(insert)
  act(() => editor.contentDOM.blur())
  await waitFor(() => expect(editor.state.doc.toString()).toContain("[15, 60]"))
  rerender(field(external))
  external.center[0] = 19
  rerender(field(external))
  await waitFor(() => expect(editor.state.doc.toString()).toContain("[19, 60]"))
  expect(onChange.mock.calls).toEqual([[draft]])
})
