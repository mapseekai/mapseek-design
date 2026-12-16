import { Color, latest } from "@maplibre/maplibre-gl-style-spec"
import { type LayerSpecification } from "maplibre-gl"

export function changeType(layer: LayerSpecification, newType: string): LayerSpecification {
  const changedPaintProps: LayerSpecification["paint"] = { ...layer.paint }
  Object.keys(changedPaintProps).forEach((propertyName) => {
    if (
      !(
        propertyName in
        latest[`paint_${newType}` as Extract<keyof typeof latest, `paint_${string}`>]
      )
    ) {
      delete changedPaintProps[propertyName as keyof LayerSpecification["paint"]]
    }
  })

  const changedLayoutProps: LayerSpecification["layout"] = { ...layer.layout }
  Object.keys(changedLayoutProps).forEach((propertyName) => {
    if (
      !(
        propertyName in
        latest[`layout_${newType}` as Extract<keyof typeof latest, `layout_${string}`>]
      )
    ) {
      delete changedLayoutProps[propertyName as keyof LayerSpecification["layout"]]
    }
  })

  if (newType === "symbol" && layer.type !== "symbol") {
    Object.assign(changedLayoutProps, { "symbol-placement": "point", "text-anchor": "center" })
  }

  return {
    ...layer,
    paint: changedPaintProps,
    layout: changedLayoutProps,
    type: newType,
  } as LayerSpecification
}

/** A {@property} in either the paint our layout {@group} has changed
 * to a {@newValue}.
 */
export function changeProperty(
  layer: LayerSpecification,
  group: keyof LayerSpecification | null,
  property: string,
  newValue: unknown,
): LayerSpecification {
  // Remove the property if undefined
  if (newValue === undefined) {
    if (group) {
      const currentGroup = layer[group] as Record<string, unknown> | undefined
      const nextGroup: Record<string, unknown> = { ...currentGroup }
      delete nextGroup[property]

      const newLayer = { ...layer } as Record<string, unknown>
      if (Object.keys(nextGroup).length < 1) {
        delete newLayer[group]
      } else {
        newLayer[group] = nextGroup
      }
      return newLayer as LayerSpecification
    } else {
      const newLayer = { ...layer } as Record<string, unknown>
      delete newLayer[property]
      return newLayer as LayerSpecification
    }
  } else {
    if (group) {
      const currentGroup = layer[group] as Record<string, unknown> | undefined
      const nextGroup = { ...currentGroup, [property]: newValue }
      // MapLibre ignores background-color while a pattern is set, even for missing sprites.
      if (
        layer.type === "background" && group === "paint" && property === "background-color" &&
        (typeof newValue !== "string" || Color.parse(newValue))
      ) {
        delete nextGroup["background-pattern"]
      }
      return { ...layer, [group]: nextGroup } as LayerSpecification
    } else {
      return {
        ...layer,
        [property]: newValue,
      } as LayerSpecification
    }
  }
}

export function layerPrefix(name: string) {
  return name.replace(" ", "-").replace("_", "-").split("-")[0]
}

export function findClosestCommonPrefix(layers: LayerSpecification[], idx: number) {
  const currentLayerPrefix = layerPrefix(layers[idx].id)
  let closestIdx = idx
  for (let i = idx; i > 0; i--) {
    const previousLayerPrefix = layerPrefix(layers[i - 1].id)
    if (previousLayerPrefix === currentLayerPrefix) {
      closestIdx = i - 1
    } else {
      return closestIdx
    }
  }
  return closestIdx
}
