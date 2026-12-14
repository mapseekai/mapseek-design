// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { waitForJsonEditor } from "../test/wait-for-json-editor"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import SourcePropertyEditor from "./SourcePropertyEditor"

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
  async function changeJson(value: unknown, index = 0) {
    const view = await waitForJsonEditor(index)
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
  it("preserves promoteId mappings and rejects duplicate layer keys", () => {
    const onChange = vi.fn()
    render(
      <SourcePropertyEditor
        name="promoteId"
        value={{
          roads: "id",
          water: "fid",
        }}
        onChange={onChange}
        validate={() => []}
      />,
    )
    const keys = screen.getAllByRole("textbox", {
      name: "Source Layer",
    })
    fireEvent.change(keys[0], {
      target: {
        value: "water",
      },
    })
    fireEvent.blur(keys[0])
    expect(onChange).not.toHaveBeenCalled()
    const values = screen.getAllByRole("textbox", {
      name: "ID property",
    })
    fireEvent.change(values[0], {
      target: {
        value: "road_id",
      },
    })
    fireEvent.blur(values[0])
    expect(onChange).toHaveBeenLastCalledWith({
      roads: "road_id",
      water: "fid",
    })
  })
  it("validates cluster map expressions in source context", async () => {
    const onChange = vi.fn()
    const validate = (clusterProperties: unknown) =>
      validateStyleMin({
        version: 8,
        sources: {
          g: {
            type: "geojson",
            data: {
              type: "FeatureCollection",
              features: [],
            },
            cluster: true,
            clusterProperties,
          },
        },
        layers: [],
      } as unknown as Parameters<typeof validateStyleMin>[0]).map((e) => e.message)
    render(
      <SourcePropertyEditor
        name="clusterProperties"
        value={{
          sum: ["+", 1],
        }}
        onChange={onChange}
        validate={validate}
      />,
    )
    await changeJson(["zoom"])
    expect(onChange).not.toHaveBeenCalled()
    expect(Object.values(useEditorUiStore.getState().draftErrors).flat().join()).toContain("zoom")
  })
})
