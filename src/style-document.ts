import { latest, validateStyleMin } from '@maplibre/maplibre-gl-style-spec'
import type { StyleSpecification } from 'maplibre-gl'

// The spec's array validator checks each layer ID against all preceding IDs.
// For large, normalized documents check uniqueness once, then use the same
// spec validators. Keep the full validator's diagnostics for invalid input.
export function validateDocument(style: StyleSpecification) {
  const layers = style?.layers
  if (!Array.isArray(layers) || layers.length < 128 || style.version !== 8) return validateStyleMin(style)

  const ids = new Set<string>()
  for (const layer of layers) {
    if (typeof layer?.id !== 'string' || !layer.id || 'ref' in layer || ids.has(layer.id)) return validateStyleMin(style)
    ids.add(layer.id)
  }
  if (validateStyleMin({ ...style, layers: [] }).length) return validateStyleMin(style)
  for (let i = 0; i < layers.length; i++) {
    // Omitting arrayIndex disables only the duplicate-ID prefix scan.
    const errors = validateStyleMin.layer({
      key: `layers[${i}]`, value: layers[i], style, styleSpec: latest,
    })
    if (errors.length) return validateStyleMin(style)
  }
  return []
}

export function assertStyleDocument(value: unknown): asserts value is StyleSpecification {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('A MapLibre style must be a JSON object.')
  }
  // MapLibre's signature requires a StyleSpecification before the runtime validator runs.
  const errors = validateDocument(value as StyleSpecification)
  if (errors.length > 0) {
    throw new TypeError(errors.map((error) => error.message).join('\n'))
  }
}
