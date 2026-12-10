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
    expect(markup).toContain("w-[240px]")
    expect(markup).toContain("w-[min(304px,calc(100vw-4rem))]")
    expect(markup).toContain("inset-x-0")
    expect(markup).not.toContain("top-[48px]")
    expect(markup).not.toContain("bg-slate-950")
    expect(markup).not.toContain("bg-black")
    expect(markup).not.toContain("w-[calc(100%-640px)]")
  })
})
