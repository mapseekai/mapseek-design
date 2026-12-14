import { beforeEach } from "vitest"

const translation = vi.hoisted(() => ({
  t: (key: string): string => key,
}))

import { v8 } from "@maplibre/maplibre-gl-style-spec"
import type { ComponentType, ReactNode } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
// @vitest-environment jsdom
import { afterEach, describe, expect, it, test, vi } from "vitest"
import zh from "../i18n/locales/zh.json"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { maplibreStyleSpec as latest } from "../../index"
import type { StyleFieldSpec, StyleSpecRoot } from "../../style-spec-types"
import SourceEditor from "./modals/ModalSourcesTypeEditor"
import SpecObjectEditor from "./SpecObjectEditor"

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => translation.t(key),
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
vi.mock("../i18n", () => ({
  default: {
    t: (key: string) => key,
  },
}))
describe("SpecObjectEditor", () => {
  beforeEach(() => {
    translation.t = (key) => (zh as Record<string, string>)[key] ?? key
  })
  test("source labels are readable while form updates retain schema keys", () => {
    const change = vi.fn()
    const value = {
      type: "vector",
      url: "https://example.test/source.json",
      minzoom: 2,
    }
    const view = render(
      <SpecObjectEditor
        value={value}
        spec={v8.source_vector}
        exclude={["type"]}
        onChange={change}
      />,
    )
    try {
      expect(view.getByText("数据源地址")).toBeTruthy()
      expect(view.getByText("瓦片编号方式")).toBeTruthy()
      expect(view.getByText("要素 ID 字段 · JSON 编辑器")).toBeTruthy()
      expect(view.getByText("将属性字段用作要素 ID，可按源图层分别设置。")).toBeTruthy()
      expect(view.getByText("XYZ")).toBeTruthy()
      fireEvent.change(view.getByLabelText("minzoom"), {
        target: {
          value: "3",
        },
      })
      expect(change).toHaveBeenLastCalledWith({
        ...value,
        minzoom: 3,
      })
      expect(value.minzoom).toBe(2)
    } finally {
      cleanup()
    }
  })
})
describe("spec-alignment", () => {
  beforeEach(() => {
    translation.t = (key) => key
  })
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("protects required coordinates and tolerates incomplete imported sources", () => {
    const onChange = vi.fn()
    render(
      <SpecObjectEditor
        value={{
          type: "image",
          url: "https://example.test/i.png",
          coordinates: [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ],
        }}
        spec={latest.source_image}
        exclude={["type"]}
        onChange={onChange}
      />,
    )
    expect(
      screen.queryByRole("button", {
        name: /^Reset property/,
      }),
    ).toBeNull()
    cleanup()
    expect(() =>
      render(
        <SourceEditor
          mode="image"
          source={{
            type: "image",
            url: "x",
          }}
          onChange={() => {}}
        />,
      ),
    ).not.toThrow()
  })
  it.each(["light", "sky"])(
    "exposes every %s transition without spurious unset errors",
    (group) => {
      const groupSpec = (latest as StyleSpecRoot)[group] as Record<string, StyleFieldSpec>
      render(<SpecObjectEditor value={{}} spec={groupSpec} onChange={() => {}} />)
      for (const [key, spec] of Object.entries(groupSpec)) {
        if (spec.transition) expect(screen.getByText(`Transition · ${key}`)).toBeTruthy()
      }
      expect(Object.values(useEditorUiStore.getState().draftErrors).flat()).toEqual([])
    },
  )
  it("does not mount invalid empty JSON for optional source fields", () => {
    render(
      <SpecObjectEditor
        value={{
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: [],
          },
        }}
        spec={latest.source_geojson}
        exclude={["type"]}
        onChange={() => {}}
      />,
    )
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat()).toEqual([])
  })
})
