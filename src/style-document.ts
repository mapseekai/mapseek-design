import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec'
import type { StyleSpecification } from 'maplibre-gl'

export function assertStyleDocument(value: unknown): asserts value is StyleSpecification {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('A MapLibre style must be a JSON object.')
  }
  // MapLibre's signature requires a StyleSpecification before the runtime validator runs.
  const errors = validateStyleMin(value as Parameters<typeof validateStyleMin>[0])
  if (errors.length > 0) {
    throw new TypeError(errors.map((error) => error.message).join('\n'))
  }
}
