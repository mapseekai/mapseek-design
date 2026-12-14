// @vitest-environment jsdom

import { type ComponentType, type ReactNode, useState } from "react"
import { forceLinting } from "@codemirror/lint"
import { act, cleanup, render, screen } from "@testing-library/react"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { maplibreStyleSpec as latest } from "../../index"
import InputJson from "./InputJson"

vi.mock("../i18n", () => ({
  default: {
    t: (key: string) => key,
  },
}))
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      dir: () => "ltr",
    },
  }),
  Trans: ({ children }: { children?: ReactNode }) => children,
  withTranslation:
    () =>
    <P extends object>(Component: ComponentType<P & { t: (key: string) => string }>) =>
    (props: P) => <Component {...props} t={(key: string) => key} />,
}))
describe("InputJson", () => {
  describe("InputJson scroll layout", () => {
    it("adds full-height layout classes when withScroll is enabled", () => {
      const markup = renderToStaticMarkup(
        <InputJson
          lintType="json"
          value={{
            version: 8,
          }}
          onChange={() => {}}
          withScroll={true}
        />,
      )
      expect(markup).toMatch(/class="[^"]*h-full[^"]*" data-wd-key="json-editor"/)
      expect(markup).toMatch(/class="[^"]*min-h-0[^"]*" data-wd-key="json-editor"/)
    })
  })
})
describe("spec-alignment", () => {
  async function changeJson(value: unknown, index = 0) {
    const view = await waitForJsonEditor(index)
    act(() =>
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: JSON.stringify(value),
        },
      }),
    )
  }
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("checks property and filter context before committing JSON", async () => {
    const onChange = vi.fn()
    render(
      <InputJson
        lintType="expression"
        propertyKey="text-font"
        propertyType="layout"
        spec={latest.layout_symbol["text-font"]}
        value={["literal", ["Noto Sans"]]}
        onChange={onChange}
      />,
    )
    await changeJson(["get", "font"])
    expect(onChange).not.toHaveBeenCalled()
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat().join()).toContain(
      "literals",
    )
    cleanup()
    render(
      <InputJson lintType="expression" propertyKey="filter" value={["all"]} onChange={onChange} />,
    )
    await changeJson(["==", ["feature-state", "selected"], true])
    expect(onChange).not.toHaveBeenCalled()
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat().join()).toContain(
      "feature-state",
    )
  })
})
describe("muse-regressions", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("retains invalid JSON locally and commits only a valid style", async () => {
    const onChange = vi.fn()
    render(
      <InputJson
        lintType="style"
        value={{
          version: 8,
          sources: {},
          layers: [],
        }}
        onChange={onChange}
      />,
    )
    const view = await waitForJsonEditor()
    const edit = (value: unknown) =>
      act(() =>
        view.dispatch({
          changes: {
            from: 0,
            to: view.state.doc.length,
            insert: JSON.stringify(value),
          },
        }),
      )
    edit({
      version: 8,
      sprite: 123,
      sources: {},
      layers: [],
    })
    expect(onChange).not.toHaveBeenCalled()
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat().join()).toContain("sprite")
    const valid = {
      version: 8,
      name: "fixed",
      sources: {},
      layers: [],
    }
    edit(valid)
    expect(onChange).toHaveBeenLastCalledWith(valid)
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat()).toEqual([])
  })
  it.each(["before the invalid edit", "after the invalid edit"])(
    "keeps a newer invalid draft on blur when the parent echoes %s",
    async (echoTiming) => {
      const initial = { version: 8, sources: {}, layers: [] }
      const onChange = vi.fn()
      let echo: (() => void) | undefined
      function Controlled() {
        const [value, setValue] = useState<object>(initial)
        return (
          <InputJson
            lintType="style"
            value={value}
            onChange={(next) => {
              onChange(next)
              if (echoTiming === "before the invalid edit") setValue(next)
              else echo = () => setValue(next)
            }}
          />
        )
      }

      render(<Controlled />)
      const editor = await waitForJsonEditor()
      await act(async () => editor.focus())
      const edit = (insert: string) =>
        act(async () =>
          editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert } }),
        )
      const valid = { ...initial, name: "Updated" }
      await edit(JSON.stringify(valid))
      expect(onChange.mock.calls).toEqual([[valid]])

      const draft = JSON.stringify(valid).slice(0, -1) + ',"metadata":{"draft":"keep me"'
      await edit(draft)
      await act(async () => echo?.())
      expect(screen.queryByRole("alert")?.textContent).toBeTruthy()
      await act(async () => editor.contentDOM.blur())

      expect(editor.state.doc.toString()).toBe(draft)
      expect(screen.queryByRole("alert")?.textContent).toBeTruthy()
      expect(Object.values(useEditorUiStore.getState().draftErrors).flat()).not.toHaveLength(0)
      expect(onChange.mock.calls).toEqual([[valid]])

      const fixed = draft + "}}"
      await edit(fixed)
      expect(onChange).toHaveBeenLastCalledWith(JSON.parse(fixed))
      expect(Object.values(useEditorUiStore.getState().draftErrors).flat()).toEqual([])
    },
  )

  it("validates a submitted JSON text once for a stable validation context", async () => {
    const validate = vi.fn(() => [])
    const onChange = vi.fn()
    render(
      <InputJson lintType="json" value={{ page: 1 }} onChange={onChange} validateValue={validate} />,
    )
    const editor = await waitForJsonEditor()
    validate.mockClear()

    await act(async () =>
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: '{"page":2}' },
      }),
    )
    await act(async () => forceLinting(editor))
    expect(onChange).toHaveBeenCalledWith({ page: 2 })
    expect(validate.mock.calls).toEqual([[{ page: 2 }]])
  })

  it("mounts the real CodeMirror editor and reports style semantics", async () => {
    render(
      <InputJson
        lintType="style"
        value={{
          version: 8,
          sources: {},
          layers: [
            {
              id: "bad",
              type: "line",
              source: "missing",
            },
          ],
        }}
        onChange={() => {}}
      />,
    )
    await waitForJsonEditor()
    expect(screen.getAllByRole("alert").some((node) => node.textContent?.includes("missing"))).toBe(
      true,
    )
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat().join()).toContain(
      "missing",
    )
  })
})
