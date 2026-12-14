// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState, type ComponentType, type ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import InputArray from "./InputArray"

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
  it.each([2, 3, 4])(
    "retains partial drafts when entering an unset %i-component array",
    (length) => {
      const onChange = vi.fn()
      function Fixture() {
        const [value, setValue] = useState<(string | number | undefined)[] | undefined>(undefined)
        return (
          <InputArray
            label="offset"
            type="number"
            length={length}
            value={value}
            default={Array(length).fill(0)}
            onChange={(next) => {
              onChange(next)
              setValue(next)
            }}
          />
        )
      }
      render(<Fixture />)
      for (let i = 0; i < length; i++) {
        fireEvent.focus(
          screen.getByRole("textbox", {
            name: `offset ${i + 1}`,
          }),
        )
        fireEvent.change(
          screen.getByRole("textbox", {
            name: `offset ${i + 1}`,
          }),
          {
            target: {
              value: String(i + 8),
            },
          },
        )
        fireEvent.blur(
          screen.getByRole("textbox", {
            name: `offset ${i + 1}`,
          }),
        )
      }
      expect(onChange).toHaveBeenLastCalledWith(
        Array.from(
          {
            length,
          },
          (_, i) => i + 8,
        ),
      )
      expect(onChange).not.toHaveBeenCalledWith(undefined)
    },
  )
})
