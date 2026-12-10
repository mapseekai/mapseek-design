import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import FieldMinZoom from "./FieldMinZoom"
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (value: string) => value }) }))
it("threads explicit labels through the zoom wrapper", () => {
  const markup = renderToStaticMarkup(<FieldMinZoom value={0} onChange={() => {}} />)
  expect(markup).toContain('aria-label="Min Zoom"')
})
