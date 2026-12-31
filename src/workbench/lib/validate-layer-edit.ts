import { latest, validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import type { StyleSpecification, ValidationError } from "maplibre-gl"
import { validateDocument } from "../../style-document"
import { presetGroupEnd } from "./style-library"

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
  // Only the owner and its generated siblings may change together.
  const end = presetGroupEnd(layers, index)
  if (
    !before || !layer || before.id !== layer.id || before.type !== layer.type ||
    "ref" in before || "ref" in layer ||
    oldLayers.length !== layers.length ||
    layers.some((other, i) => "ref" in other || (other !== oldLayers[i] && (
      i < index || i >= end || other.id !== oldLayers[i].id || other.type !== oldLayers[i].type
    ))) ||
    Object.keys(root).length !== Object.keys(oldRoot).length ||
    Object.entries(root).some(([key, value]) =>
      !Object.hasOwn(oldRoot, key) || oldRoot[key as keyof typeof oldRoot] !== value)
  ) return validateDocument(next)

  const errors: ValidationError[] = []
  for (let i = index; i < end; i++) {
    if (i !== index && layers[i] === oldLayers[i]) continue
    errors.push(...validateStyleMin.layer({
      key: `layers[${i}]`,
      arrayIndex: i,
      value: layers[i],
      style: next,
      styleSpec: latest,
    }))
  }
  return errors
}
