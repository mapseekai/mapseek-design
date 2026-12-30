import { beforeEach, describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import AppLayout from "./AppLayout"

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      dir: () => "ltr",
    },
  }),
}))

describe("AppLayout", () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, "document", {
      value: { body: { dir: "" } },
      writable: true,
      configurable: true,
    })
  })

  it("uses a 48px toolbar offset and dense panel widths", () => {
    const markup = renderToStaticMarkup(
      <AppLayout
        toolbar={<div>toolbar</div>}
        iconRail={<div>rail</div>}
        layerList={<div>layers</div>}
        layerEditor={<div>editor</div>}
        map={<div>map</div>}
      />,
    )

    expect(markup).toContain("top-12")
    expect(markup).toContain("w-60")
    expect(markup).toContain("w-panel-editor")
    expect(markup).toContain("inset-x-0")
    expect(markup).not.toContain("top-[48px]")
    expect(markup).not.toContain("bg-slate-950")
    expect(markup).not.toContain("bg-black")
    expect(markup).not.toContain("w-[calc(100%-640px)]")
  })

  it("uses a wider default width for the AI cartography panel on desktop screens", () => {
    const aiMarkup = renderToStaticMarkup(
      <AppLayout
        toolbar={<div>toolbar</div>}
        layerList={<div>layers</div>}
        map={<div>map</div>}
        toolKind="ai"
        toolPanel={<div>ai</div>}
      />,
    )
    const notesMarkup = renderToStaticMarkup(
      <AppLayout
        toolbar={<div>toolbar</div>}
        layerList={<div>layers</div>}
        map={<div>map</div>}
        toolKind="notes"
        toolPanel={<div>notes</div>}
      />,
    )

    expect(aiMarkup).toContain("w-panel-ai")
    expect(notesMarkup).not.toContain("w-panel-ai")
    expect(notesMarkup).toContain("w-88")
  })
})
