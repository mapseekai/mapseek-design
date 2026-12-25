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

    // No self-managed bottom margin — parent flex-col gap controls gaps
    expect(fallbackMarkup).not.toContain("mb-4")
    expect(fallbackMarkup).toContain("flex flex-col gap-2")
    expect(fallbackMarkup).toContain("border-t")
    expect(fallbackMarkup).not.toContain("uppercase")
    expect(fallbackMarkup).not.toContain("font-bold")

    expect(fallbackMarkup).not.toContain("rounded")

    expect(markup).not.toContain("mb-4")
    expect(markup).toContain("flex flex-col gap-2")
    expect(markup).toContain("border-t")
    expect(markup).not.toContain("uppercase")
    expect(markup).not.toContain("font-bold")
  })
})
