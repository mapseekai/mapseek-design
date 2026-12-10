import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, test, vi } from "vitest"
import AppIconRail from "./AppIconRail"

const state = vi.hoisted(() => ({ activeSideView: "layers" }))
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock("../lib/store/editor-ui-store", () => ({
  useEditorUiStore: (selector: (value: typeof state) => unknown) => selector(state),
}))

describe("AppIconRail active state", () => {
  test.each(["layers", "sources", "codeEditor", "settings"])(
    "keeps a single pressed navigation item for %s",
    (activeSideView) => {
      state.activeSideView = activeSideView
      const markup = renderToStaticMarkup(createElement(AppIconRail, { onViewChange: () => {} }))
      expect(markup.match(/aria-pressed="true"/g)).toHaveLength(1)
      expect(markup.match(/aria-pressed="false"/g)).toHaveLength(3)
      expect(markup).not.toContain("Global State")
      expect(markup).not.toContain("mt-auto")
      expect(markup.indexOf('title="Data Sources"')).toBeLessThan(markup.indexOf('title="Code"'))
      expect(markup.indexOf('title="Code"')).toBeLessThan(markup.indexOf('title="Settings"'))
      expect(markup).toContain("aria-pressed:bg-selection-bg")
      expect(markup).toContain("aria-pressed:text-primary")
    },
  )
})
