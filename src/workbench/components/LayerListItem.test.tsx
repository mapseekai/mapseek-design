import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { LayerListMenus } from "./LayerActionsMenu"
import LayerListItem from "./LayerListItem"

describe("LayerListItem", () => {
  it("renders selected row with the sidebar active style", () => {
    const markup = renderToStaticMarkup(
      <LayerListMenus actions={() => undefined}>
        <ul>
          <LayerListItem
            layerIndex={0}
            layerId="background"
            layerType="background"
            isSelected
            onLayerSelect={() => {}}
            onLayerVisibilityToggle={() => {}}
          />
        </ul>
      </LayerListMenus>,
    )

    expect(markup).toMatch(/<button[^>]*aria-current="true"/)
    expect(markup).not.toContain('aria-pressed="true"')
    expect(markup).toContain("border-primary/20")
    expect(markup).toContain("bg-selection-bg")
    expect(markup).not.toContain("before:w-[2px]")
    expect(markup).not.toContain("before:bg-primary")
    expect(markup).toContain('title="Hide layer"')
    expect(markup).not.toContain('data-slot="tooltip-trigger"')
    // 删除、复制收进 ⋯ 菜单与右键菜单，行内只保留显隐
    expect(markup).toContain('aria-label="More layer actions"')
    expect(markup).not.toContain('aria-label="Delete layer"')
    expect(markup).toContain('aria-label="Hide layer"')
    expect(markup).toContain('title="background"')
    expect(markup).not.toContain("bg-panel-active")
    expect(markup).not.toContain("ring-panel-accent/50")
  })
})
