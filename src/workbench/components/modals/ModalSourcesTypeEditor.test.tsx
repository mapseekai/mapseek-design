// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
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
  it("keeps source property edits in the dialog until confirmed and discards cancellation", async () => {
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
    const open = screen.getByText("All source properties", { selector: "button" })
    const openDialog = async () => {
      fireEvent.click(open)
      return within(await screen.findByRole("dialog"))
    }
    const first = await openDialog()
    fireEvent.change(first.getByRole("textbox", { name: "minzoom" }), { target: { value: "3" } })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(first.getByText("Cancel", { selector: "button" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    const second = await openDialog()
    const minZoom = second.getByRole<HTMLInputElement>("textbox", { name: "minzoom" })
    expect(minZoom.value).toBe("0")
    fireEvent.change(minZoom, { target: { value: "4" } })
    fireEvent.click(second.getByText("Confirm", { selector: "button" }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      type: "vector",
      url: "https://example.com/tiles.json",
      minzoom: 4,
    })
  }, 15_000)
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
