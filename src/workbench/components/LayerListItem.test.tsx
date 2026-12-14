import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("@dnd-kit/sortable", () => ({
  useSortable: () => ({
    attributes: {
      role: "button",
      tabIndex: 0,
      "aria-describedby": "sortable-item",
    },
    listeners: {},
    setNodeRef: () => {},
    transform: null,
    transition: null,
    isDragging: false,
  }),
}))

vi.mock("@dnd-kit/utilities", () => ({
  CSS: {
    Transform: {
      toString: () => undefined,
    },
  },
}))

import LayerListItem from "./LayerListItem"

describe("LayerListItem", () => {
  it("renders selected row with the sidebar active style", () => {
    const markup = renderToStaticMarkup(
      <ul>
        <LayerListItem
          layerIndex={0}
          layerId="background"
          layerType="background"
          isSelected
          onLayerSelect={() => {}}
          onLayerCopy={() => {}}
          onLayerDestroy={() => {}}
          onLayerVisibilityToggle={() => {}}
        />
      </ul>,
    )

    // Label is a div with role=button (click area spans the whole label)
    expect(markup).toContain('role="button"')
    expect(markup).toContain('aria-pressed="true"')
    expect(markup).toContain("border-primary/20")
    expect(markup).toContain("bg-selection-bg")
    expect(markup).not.toContain("before:w-[2px]")
    expect(markup).not.toContain("before:bg-primary")
    expect(markup).toContain('title="隐藏图层"')
    expect(markup).not.toContain('data-slot="tooltip-trigger"')
    // 删除、复制收进 ⋯ 菜单与右键菜单，行内只保留显隐
    expect(markup).toContain('aria-label="更多图层操作"')
    expect(markup).not.toContain('aria-label="删除图层"')
    expect(markup).toContain('aria-label="隐藏图层"')
    expect(markup).not.toContain('title="background"')
    expect(markup).not.toContain("bg-panel-active")
    expect(markup).not.toContain("ring-panel-accent/50")
  })
})
