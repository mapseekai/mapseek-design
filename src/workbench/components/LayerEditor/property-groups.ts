import { v8 } from "@maplibre/maplibre-gl-style-spec"
import { IconBrush, IconEye, IconLayout, IconMapPin, IconTypography, type IconProps } from "@tabler/icons-react"
import type { ComponentType } from "react"
import type { TFunction } from "i18next"
import type { LayerSpecification } from "maplibre-gl"
import type { StyleSpecRoot } from "../../../style-spec-types"

export interface LayerPropertyGroup {
  id: string
  title: string
  fields: string[]
}

export const DETAIL_ICONS: Record<string, ComponentType<IconProps>> = {
  patterns: IconBrush,
  "stroke-detail": IconBrush,
  layout: IconLayout,
  geometry: IconLayout,
  effects: IconEye,
  text: IconTypography,
  icon: IconMapPin,
  position: IconMapPin,
  placement: IconLayout,
}

type LayerType = LayerSpecification["type"]
type LayerProperty<T extends LayerType> =
  | keyof NonNullable<Extract<LayerSpecification, { type: T }>["paint"]>
  | keyof NonNullable<Extract<LayerSpecification, { type: T }>["layout"]>

const TEXT_FIELDS = ["text-field", "text-color", "text-size", "text-opacity"] as const
const ICON_FIELDS = ["icon-image", "icon-color", "icon-size", "icon-opacity"] as const
const COMMON_FIELDS_BY_TYPE = {
  background: ["background-color", "background-opacity"],
  fill: ["fill-color", "fill-opacity", "fill-outline-color"],
  line: ["line-color", "line-width", "line-opacity", "line-dasharray"],
  circle: ["circle-color", "circle-radius", "circle-opacity", "circle-stroke-color", "circle-stroke-width"],
  "fill-extrusion": [
    "fill-extrusion-color",
    "fill-extrusion-height",
    "fill-extrusion-base",
    "fill-extrusion-opacity",
  ],
  symbol: [...TEXT_FIELDS, ...ICON_FIELDS],
  heatmap: ["heatmap-color", "heatmap-radius", "heatmap-intensity", "heatmap-opacity"],
  raster: ["raster-opacity", "raster-saturation", "raster-contrast"],
  hillshade: ["hillshade-exaggeration", "hillshade-shadow-color", "hillshade-highlight-color"],
  "color-relief": ["color-relief-color", "color-relief-opacity"],
} satisfies { [T in LayerType]: readonly LayerProperty<T>[] }

export function getLayerPropertyGroups(
  type: LayerType,
  t: TFunction,
  symbolContent: "text" | "icon" | "both" = "both",
): LayerPropertyGroup[] {
  const spec = v8 as StyleSpecRoot
  const fields = new Set([
    ...Object.keys((spec[`paint_${type}`] as Record<string, unknown> | undefined) ?? {}),
    ...Object.keys((spec[`layout_${type}`] as Record<string, unknown> | undefined) ?? {}),
  ])
  const groups: LayerPropertyGroup[] = []
  const add = (id: string, title: string, candidates: readonly string[]) => {
    const selected = candidates.filter((field) => fields.delete(field))
    if (selected.length > 0) groups.push({ id, title: t(title), fields: selected })
  }

  const common = type === "symbol" && symbolContent !== "both"
    ? symbolContent === "icon" ? ICON_FIELDS : TEXT_FIELDS
    : COMMON_FIELDS_BY_TYPE[type] ?? []
  add("common", "Common styles", common)

  if (type === "line") {
    add("patterns", "Pattern and gradient", ["line-pattern", "line-gradient"])
    add("stroke-detail", "Cap and join", [
      "line-gap-width",
      "line-cap",
      "line-join",
      "line-round-limit",
      "line-miter-limit",
    ])
    add("layout", "Layout and offset", [
      "line-offset",
      "line-translate",
      "line-translate-anchor",
      "line-sort-key",
    ])
    add("effects", "Effects", ["line-blur", "line-layer-opacity"])
  } else if (type === "symbol") {
    add("text", "Text details", [
      ...TEXT_FIELDS,
      "text-font",
      "text-halo-color",
      "text-halo-width",
      "text-halo-blur",
      "text-transform",
    ])
    add("icon", "Icon details", [...ICON_FIELDS, "icon-halo-color", "icon-halo-width", "icon-halo-blur"])
    add("position", "Position and spacing", [
      "text-anchor",
      "text-offset",
      "text-justify",
      "text-letter-spacing",
      "text-line-height",
      "text-max-width",
      "icon-anchor",
      "icon-offset",
      "text-rotate",
      "icon-rotate",
    ])
    add("placement", "Placement and collision", [
      "symbol-placement",
      "symbol-spacing",
      "text-overlap",
      "icon-overlap",
      "text-allow-overlap",
      "icon-allow-overlap",
      "text-padding",
      "icon-padding",
      "text-optional",
      "icon-optional",
    ])
  } else {
    add("patterns", "Pattern", [`${type}-pattern`])
    add("geometry", "Position and geometry", [...fields].filter(
      (field) => /-(translate|translate-anchor|offset|blur|gap-width)$/.test(field),
    ))
    if (type === "raster") {
      add("image", "Color adjustments", [
        "raster-brightness-min",
        "raster-brightness-max",
        "raster-hue-rotate",
      ])
    }
  }

  add("advanced", "Advanced rendering", [...fields])
  return groups
}
