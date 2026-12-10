// @vitest-environment jsdom

import { cleanup } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useEditorUiStore } from "./store/editor-ui-store"
import { maplibreStyleSpec as latest } from "../../index"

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
  Trans: ({ children }: any) => children,
  withTranslation: () => (C: any) => (props: any) => <C {...props} t={(key: string) => key} />,
}))
describe("spec-alignment", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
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
      for (const field of Object.values(fields as any) as any[]) {
        for (const item of [field, ...Object.values(field.values ?? {})] as any[]) {
          if (item?.doc) expect(zh[item.doc as keyof typeof zh], item.doc).toBeTruthy()
        }
      }
    }
  })
})
