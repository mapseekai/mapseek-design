import capitalize from "lodash.capitalize"

const propertyLabels: Record<string, string> = {
  "fill-color": "Fill color",
  "fill-opacity": "Fill opacity",
  "fill-layer-opacity": "Fill layer opacity",
  "fill-outline-color": "Fill outline color",
  "fill-pattern": "Fill pattern",
  "line-color": "Line color",
  "line-width": "Line width",
  "line-opacity": "Line opacity",
  "line-layer-opacity": "Line layer opacity",
  "line-pattern": "Line pattern",
  "line-offset": "Line offset",
  "line-translate": "Line translate",
  "line-translate-anchor": "Line translate anchor",
  "line-gradient": "Line gradient",
  "background-color": "Background color",
  "background-opacity": "Background opacity",
  "background-pattern": "Background pattern",
  "circle-color": "Circle fill color",
  "circle-stroke-color": "Circle stroke color",
  "circle-stroke-width": "Circle stroke width",
  "circle-radius": "Circle radius",
  "text-field": "Label text",
  "text-size": "Text size",
  "text-color": "Text color",
  "text-halo-color": "Text halo color",
  "text-halo-width": "Text halo width",
  "icon-image": "Icon image",
  "icon-size": "Icon size",
  "icon-color": "Icon color",
  "icon-halo-color": "Icon halo color",
  "icon-halo-width": "Icon halo width",
  "fill-extrusion-color": "Extrusion fill color",
  "heatmap-color": "Heatmap color ramp",
}

export default function labelFromFieldName(fieldName: string) {
  const label = propertyLabels[fieldName]
  if (label) return label
  let fallback
  const parts = fieldName.split("-")
  if (parts.length > 1) {
    fallback = fieldName.split("-").slice(1).join(" ")
  } else {
    fallback = fieldName
  }
  return capitalize(fallback)
}
