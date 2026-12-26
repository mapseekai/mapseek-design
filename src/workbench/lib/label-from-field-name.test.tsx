// @vitest-environment jsdom

import type { ComponentType, ReactNode } from "react"
import { cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "./store/editor-ui-store"
import { maplibreStyleSpec as latest } from "../../index"
import type { StyleFieldSpec, StyleFieldValueDoc } from "../../style-spec-types"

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
  it("shows the line cap help without requesting unbundled style spec illustrations", async () => {
    const { default: Doc } = await import("../components/Doc")
    const { container } = render(<Doc fieldSpec={latest.layout_line["line-cap"]} />)
    expect(container.textContent).toContain("The display of line endings.")
    expect(container.textContent).toContain("round")
    expect(container.querySelector("img")).toBeNull()
  })
  it("keeps distinct cartographic labels and Chinese descriptions for every layer property", async () => {
    const { default: label } = await import("./label-from-field-name")
    const { default: zh } = await import("../i18n/locales/zh.json")
    expect(label("fill-color")).toBe("Fill color")
    expect(label("line-color")).toBe("Line color")
    expect(label("fill-outline-color")).toBe("Fill outline color")
    expect(zh[label("fill-color") as keyof typeof zh]).toBe("填充色")
    for (const [group, fields] of Object.entries(latest)) {
      if (!/^(paint|layout)_/.test(group)) continue
      for (const field of Object.values(fields as Record<string, StyleFieldSpec>)) {
        for (const item of [field, ...Object.values(field.values ?? {})]) {
          const doc = (item as StyleFieldValueDoc | undefined)?.doc
          if (doc) expect(zh[doc as keyof typeof zh], doc).toBeTruthy()
        }
      }
    }
  })
})
