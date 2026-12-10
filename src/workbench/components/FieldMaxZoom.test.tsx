import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import FieldMaxZoom from "./FieldMaxZoom"
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (value: string) => value }) }))
it("threads explicit labels through the zoom wrapper", () => {
  const markup = renderToStaticMarkup(<FieldMaxZoom value={24} onChange={() => {}} />)
  expect(markup).toContain('aria-label="Max Zoom"')
})
