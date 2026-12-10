import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import Block from "./Block"

describe("Block", () => {
  it("wideMode renders label and action in a shared header row above content", () => {
    const markup = renderToStaticMarkup(
      <Block wideMode label="fill-color" action={<button>ƒ</button>}>
        <input />
      </Block>,
    )
    // Outer container is flex-col (vertical stack)
    expect(markup).toContain("flex-col")
    // Header row uses justify-between (label and action side by side)
    expect(markup).toContain("justify-between")
    // Content gets full width
    expect(markup).toContain("w-full min-w-0")
  })

  it("default mode (no wideMode, no inline) renders three-column horizontal layout", () => {
    const markup = renderToStaticMarkup(
      <Block label="fill-color">
        <input />
      </Block>,
    )
    // Label gets fixed 96px width
    expect(markup).toContain("w-[96px]")
    // No vertical stacking
    expect(markup).not.toContain("flex-col")
  })
})
