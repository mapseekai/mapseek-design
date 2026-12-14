// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { featureFilter, validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { cleanup } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { isLayerHidden, toggleVisibility } from "../lib/layer-visibility"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import SingleFilterEditor from "./SingleFilterEditor"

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
describe("spec-alignment", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("preserves empty membership and reversible visibility expressions", () => {
    const onChange = vi.fn()
    new SingleFilterEditor({
      filter: ["in", "x", "a"],
      onChange,
    }).onFilterPartChanged("in", "x", [])
    expect(
      featureFilter(onChange.mock.calls[0][0], "filter").filter(
        {
          zoom: 0,
        },
        {
          type: 1,
          properties: {
            x: "",
          },
        } as unknown as Parameters<ReturnType<typeof featureFilter>["filter"]>[1],
      ),
    ).toBe(false)
    const original = ["case", ["==", ["global-state", "shown"], true], "visible", "none"]
    const hidden = toggleVisibility(original)
    expect(isLayerHidden(hidden)).toBe(true)
    expect(toggleVisibility(hidden)).toEqual(original)
    expect(
      validateStyleMin({
        version: 8,
        sources: {},
        layers: [
          {
            id: "b",
            type: "background",
            layout: {
              visibility: hidden,
            },
          },
        ],
      }),
    ).toEqual([])
  })
})
describe("muse-regressions", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("preserves typed filter values and commas during property edits", () => {
    const onChange = vi.fn()
    const filter = ["in", "key", "001", "true", "A,B", 1, false]
    const editor = new SingleFilterEditor({
      filter,
      onChange,
    })
    editor.onFilterPartChanged(
      "in",
      "newKey",
      filter.slice(2) as (string | number | boolean)[],
    )
    expect(onChange).toHaveBeenCalledWith(["in", "newKey", "001", "true", "A,B", 1, false])
  })
})
