// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import GlobalStatePanel from "./GlobalStatePanel"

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
describe("muse-regressions", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("preserves global-state types and rejects duplicate variable names", async () => {
    const onStyleChanged = vi.fn()
    render(
      <GlobalStatePanel
        mapStyle={{
          id: "s",
          version: 8,
          sources: {},
          layers: [],
          state: {
            count: {
              default: 0,
            },
            enabled: {
              default: false,
            },
          },
        }}
        onStyleChanged={onStyleChanged}
      />,
    )
    const names = screen.getAllByRole("textbox", {
      name: "Key",
    })
    fireEvent.change(names[0], {
      target: {
        value: "enabled",
      },
    })
    fireEvent.blur(names[0])
    expect(onStyleChanged).not.toHaveBeenCalled()
    expect(useEditorUiStore.getState().infos.join()).toContain("unique")
    const view = await waitForJsonEditor(1)
    expect(view.state.doc.toString()).toBe("false")
    act(() =>
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: "true",
        },
      }),
    )
    expect(onStyleChanged.mock.calls.at(-1)?.[0].state).toEqual({
      count: {
        default: 0,
      },
      enabled: {
        default: true,
      },
    })
  }, 15_000)
})
