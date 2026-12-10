import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import Fieldset from "./Fieldset"

describe("Fieldset", () => {
  it("uses sharp grouped spacing without self-margin or uppercase treatment", () => {
    const fallbackMarkup = renderToStaticMarkup(
      <Fieldset label="Layout">
        <div>child</div>
      </Fieldset>,
    )

    const markup = renderToStaticMarkup(
      <Fieldset label="Layout" fieldSpec={{ doc: "Helpful docs" }}>
        <div>child</div>
      </Fieldset>,
    )

    // No self-managed bottom margin — parent space-y controls gaps
    expect(fallbackMarkup).not.toContain("mb-4")
    expect(fallbackMarkup).toContain("space-y-2")
    expect(fallbackMarkup).toContain("border-t")
    expect(fallbackMarkup).not.toContain("uppercase")
    expect(fallbackMarkup).not.toContain("font-bold")

    expect(markup).not.toContain("mb-4")
    expect(markup).toContain("space-y-2")
    expect(markup).toContain("border-t")
    expect(markup).not.toContain("uppercase")
    expect(markup).not.toContain("font-bold")
    expect(markup).not.toContain("rounded")
  })
})
