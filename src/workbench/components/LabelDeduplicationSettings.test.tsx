// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import type { LayerSpecification } from "maplibre-gl"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import LabelDeduplicationSettings from "./LabelDeduplicationSettings"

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
  function chooseOption(label: string, value: string) {
    fireEvent.click(
      screen.getByRole("combobox", {
        name: label,
      }),
    )
    fireEvent.keyDown(
      screen.getByRole("option", {
        name: value,
      }),
      {
        key: "Enter",
      },
    )
  }
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("persists the label deduplication switch and selected unique field", async () => {
    useEditorUiStore.setState({
      sources: {
        data: {
          type: "vector",
          layers: ["areas"],
          fields: {
            areas: ["uid"],
          },
        },
      },
    })
    const onChange = vi.fn()
    const layer: LayerSpecification = {
      id: "labels",
      type: "symbol",
      source: "data",
      "source-layer": "areas",
      metadata: {
        note: "keep",
      },
    }
    const view = render(<LabelDeduplicationSettings layer={layer} onChange={onChange} />)
    fireEvent.click(
      screen.getByRole("switch", {
        name: "Deduplicate polygon labels",
      }),
    )
    expect(onChange).toHaveBeenLastCalledWith(null, "metadata", {
      note: "keep",
      "mapseek:label-deduplication": {
        enabled: true,
        field: undefined,
      },
    })
    view.rerender(
      <LabelDeduplicationSettings
        layer={{
          ...layer,
          metadata: onChange.mock.calls[0][2],
        }}
        onChange={onChange}
      />,
    )
    chooseOption("Unique feature identifier", "uid")
    await waitFor(() =>
      expect(onChange.mock.calls.at(-1)?.[2]["mapseek:label-deduplication"].field).toBe("uid"),
    )
    const currentLayer = () => ({ ...layer, metadata: onChange.mock.calls.at(-1)?.[2] })
    view.rerender(<LabelDeduplicationSettings layer={currentLayer()} onChange={onChange} />)
    chooseOption("Unique feature identifier", "Feature ID")
    await waitFor(() => expect(currentLayer().metadata).toEqual({
      note: "keep",
      "mapseek:label-deduplication": { enabled: true, field: undefined },
    }))
    view.rerender(<LabelDeduplicationSettings layer={currentLayer()} onChange={onChange} />)
    expect(screen.getByRole("combobox").textContent).toContain("Feature ID")
  })
})
