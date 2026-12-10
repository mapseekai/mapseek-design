// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import ModalSourcesTypeEditor from "./ModalSourcesTypeEditor"

vi.mock("../../i18n", () => ({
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
describe("muse-regressions", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("keeps source property edits in the dialog until confirmed and discards cancellation", () => {
    const onChange = vi.fn()
    render(
      <ModalSourcesTypeEditor
        mode="tilejson_vector"
        source={{
          type: "vector",
          url: "https://example.com/tiles.json",
          minzoom: 0,
        }}
        onChange={onChange}
      />,
    )
    fireEvent.click(
      screen.getByRole("button", {
        name: "All source properties",
      }),
    )
    fireEvent.change(
      screen.getByRole("textbox", {
        name: "minzoom",
      }),
      {
        target: {
          value: "3",
        },
      },
    )
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(
      screen.getByRole("button", {
        name: "Cancel",
      }),
    )
    fireEvent.click(
      screen.getByRole("button", {
        name: "All source properties",
      }),
    )
    expect(
      (
        screen.getByRole("textbox", {
          name: "minzoom",
        }) as HTMLInputElement
      ).value,
    ).toBe("0")
    fireEvent.change(
      screen.getByRole("textbox", {
        name: "minzoom",
      }),
      {
        target: {
          value: "4",
        },
      },
    )
    fireEvent.click(
      screen.getByRole("button", {
        name: "Confirm",
      }),
    )
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      type: "vector",
      url: "https://example.com/tiles.json",
      minzoom: 4,
    })
  })
  it("shows the default XYZ source scheme without creating an explicit setting", () => {
    const onChange = vi.fn()
    const source = {
      type: "raster-dem",
      tiles: ["https://example.test/{z}/{x}/{y}.png"],
    }
    render(<ModalSourcesTypeEditor mode="tilexyz_raster-dem" source={source} onChange={onChange} />)
    expect(screen.getByText("XYZ")).toBeTruthy()
    expect(screen.queryByText("Select option...")).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
    expect(source).not.toHaveProperty("scheme")
  })
})
