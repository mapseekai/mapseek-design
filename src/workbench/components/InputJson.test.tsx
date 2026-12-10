// @vitest-environment jsdom

import { EditorView } from "@codemirror/view"
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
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
  Trans: ({ children }: any) => children,
  withTranslation: () => (Component: any) => (props: any) => (
    <Component {...props} t={(key: string) => key} />
  ),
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
  function changeJson(value: unknown, index = 0) {
    const view = EditorView.findFromDOM(
      document.querySelectorAll<HTMLElement>(".cm-editor")[index],
    )!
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
  it("checks property and filter context before committing JSON", () => {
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
    changeJson(["get", "font"])
    expect(onChange).not.toHaveBeenCalled()
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat().join()).toContain(
      "literals",
    )
    cleanup()
    render(
      <InputJson lintType="expression" propertyKey="filter" value={["all"]} onChange={onChange} />,
    )
    changeJson(["==", ["feature-state", "selected"], true])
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
    const view = EditorView.findFromDOM(document.querySelector(".cm-editor")!)!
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
    await waitFor(() => expect(document.querySelector(".cm-editor")).not.toBeNull())
    expect(screen.getAllByRole("alert").some((node) => node.textContent?.includes("missing"))).toBe(
      true,
    )
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat().join()).toContain(
      "missing",
    )
  })
})
