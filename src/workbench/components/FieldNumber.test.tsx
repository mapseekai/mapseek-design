// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import FieldNumber from "./FieldNumber"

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
  it("associates a spec label with the real control and applies numeric bounds", () => {
    const onChange = vi.fn()
    render(
      <FieldNumber
        label="Opacity"
        fieldSpec={{
          doc: "",
          minimum: 0,
          maximum: 1,
        }}
        value={0}
        onChange={onChange}
      />,
    )
    const input = screen.getByRole("textbox", {
      name: "Opacity",
    })
    expect(document.querySelector("label")?.htmlFor).toBe(input.id)
    fireEvent.change(input, {
      target: {
        value: "2",
      },
    })
    expect(onChange).not.toHaveBeenCalled()
  })
})
