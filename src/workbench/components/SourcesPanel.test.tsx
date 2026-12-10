import { ConfirmProvider } from "../ui/components/confirm-dialog"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import style from "../lib/style"
import SourcesPanel from "./SourcesPanel"

vi.mock("react-i18next", async () => {
  const actual = await vi.importActual("react-i18next")
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string) => key,
    }),
  }
})

describe("style sources panel", () => {
  it("shows external resource tabs alongside data sources", () => {
    Object.defineProperty(globalThis, "window", {
      value: {
        location: {
          protocol: "http:",
          href: "http://localhost:8888/",
        },
      },
      writable: true,
    })

    const markup = renderToStaticMarkup(
      <ConfirmProvider>
        <SourcesPanel mapStyle={style.emptyStyle} onStyleChanged={() => {}} />
      </ConfirmProvider>,
    )

    expect(markup).toContain("Data Sources")
    expect(markup).toContain("Sprites")
    expect(markup).toContain("Fonts")
  })

  it("renders add source trigger button in data source header", () => {
    Object.defineProperty(globalThis, "window", {
      value: {
        location: {
          protocol: "http:",
          href: "http://localhost:8888/",
        },
      },
      writable: true,
    })

    const markup = renderToStaticMarkup(
      <ConfirmProvider>
        <SourcesPanel mapStyle={style.emptyStyle} onStyleChanged={() => {}} />
      </ConfirmProvider>,
    )

    expect(markup).toContain('data-wd-key="sources:add-source"')
    expect(markup).not.toContain("maputnik-add-source")
    expect(markup).toContain("Add New Source")
    expect(markup).not.toContain("Change Link")
    expect(markup).not.toContain("Add Link")
  })
})
