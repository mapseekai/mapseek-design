import { latest, validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import type { StyleSpecification, ValidationError } from "maplibre-gl"

// The previous document must already be valid. Only reuse its unchanged parts
// when the edit kept the same root fields and all other layers by identity.
export function validateLayerEdit(
  previous: StyleSpecification,
  next: StyleSpecification,
  index: number,
): ValidationError[] {
  const before = previous.layers[index]
  const layer = next.layers[index]
  const { layers: oldLayers, ...oldRoot } = previous
  const { layers, ...root } = next
  if (
    !before || !layer || before.id !== layer.id || before.type !== layer.type ||
    "ref" in before || "ref" in layer ||
    oldLayers.length !== layers.length ||
    layers.some((other, i) => "ref" in other || (i !== index && other !== oldLayers[i])) ||
    Object.keys(root).length !== Object.keys(oldRoot).length ||
    Object.entries(root).some(([key, value]) =>
      !Object.hasOwn(oldRoot, key) || oldRoot[key as keyof typeof oldRoot] !== value)
  ) return validateStyleMin(next)

  return validateStyleMin.layer({
    key: `layers[${index}]`,
    arrayIndex: index,
    value: layer,
    style: next,
    styleSpec: latest,
  })
}
