// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import SpriteEditor from "./SpriteEditor"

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
  it("renders and preserves multiple sprites", async () => {
    const value = [
      {
        id: "default",
        url: "https://example.test/sprite",
      },
      {
        id: "extra",
        url: "https://example.test/icons",
      },
    ]
    expect(
      validateStyleMin({
        version: 8,
        sources: {},
        layers: [],
        sprite: value,
      }),
    ).toEqual([])
    const onChange = vi.fn()
    render(<SpriteEditor value={value} onChange={onChange} />)
    expect(screen.queryByRole("textbox")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /extra/ }))
    await screen.findByRole("textbox", { name: "Sprite URL" })
    const input = screen.getByRole("textbox", { name: "Sprite ID" })
    fireEvent.change(input, {
      target: {
        value: "other",
      },
    })
    fireEvent.blur(input)
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(onChange).toHaveBeenLastCalledWith([
      value[0],
      {
        ...value[1],
        id: "other",
      },
    ])
  })
})
