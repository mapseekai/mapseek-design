// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import FieldSourceLayer from "./FieldSourceLayer"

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
    <P extends object>(C: ComponentType<P & { t: (key: string) => string }>) =>
    (props: P) => <C {...props} t={(key: string) => key} />,
}))
describe("spec-alignment", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("supports manual source-layer without metadata", () => {
    const onChange = vi.fn()
    render(<FieldSourceLayer sourceLayerIds={[]} onChange={onChange} />)
    fireEvent.change(
      screen.getByRole("combobox", {
        name: "Source Layer",
      }),
      {
        target: {
          value: "roads",
        },
      },
    )
    expect(onChange).toHaveBeenCalledWith("roads")
  })
})
