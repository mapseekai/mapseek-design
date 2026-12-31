import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec'
import type { StyleSpecification } from 'maplibre-gl'
import { expect, it } from 'vitest'
import { assertStyleDocument, validateDocument } from './style-document'

it('accepts a valid style with application metadata', () => {
  const style: unknown = { version: 8, sources: {}, layers: [], metadata: { owner: 'demo' } }
  assertStyleDocument(style)
  expect(style.metadata).toEqual({ owner: 'demo' })
})

it('rejects non-objects and styles without the required fields', () => {
  for (const value of [null, [], 'style', { version: 8 }, { version: 7, sources: {}, layers: [] }]) {
    expect(() => assertStyleDocument(value)).toThrow(TypeError)
  }
})

function sample(count = 256): StyleSpecification {
  return {
    version: 8,
    sources: { tiles: { type: 'vector', url: 'https://example.org/tiles.json' } },
    layers: Array.from({ length: count }, (_, i) => ({
      id: 'park-' + i, type: 'fill', source: 'tiles', 'source-layer': 'land',
      filter: ['==', ['get', 'kind'], 'park'], paint: { 'fill-color': '#07f' },
    })),
  }
}

it('checks large documents without rescanning every preceding ID', () => {
  const style = sample(500)
  let reads = 0
  style.layers.forEach((layer) => {
    const id = layer.id
    Object.defineProperty(layer, 'id', { get() { reads++; return id }, enumerable: true })
  })
  expect(validateDocument(style)).toEqual([])
  expect(reads).toBeLessThan(12 * style.layers.length)
})

it.each([127, 128, 500])('matches the full spec validator for %i layers including error order and paths', count => {
  const style = sample(count)
  const check = () => {
    const expected = validateStyleMin(style)
    expect(validateDocument(style)).toEqual(expected)
    return expected
  }
  expect(check()).toHaveLength(0)
  expect(() => assertStyleDocument(style)).not.toThrow()
  style.layers[count - 1] = { id: 'last', type: 'line', source: 'missing', paint: { 'line-opacity': 2 } }
  expect(check().some(e => e.message.includes('layers[' + (count - 1) + ']'))).toBe(true)
  expect(() => assertStyleDocument(style)).toThrow(/layers\[/)
  style.layers[0].id = 'last'
  expect(check().some(e => e.message.includes('duplicate layer id'))).toBe(true)
  style.layers[0] = { id: 'first', ref: 'missing' } as unknown as StyleSpecification['layers'][number]
  expect(check().some(e => e.message.includes('ref'))).toBe(true)
  style.layers = sample(count).layers
  style.glyphs = 'invalid'
  expect(check().some(e => e.message.includes('glyphs'))).toBe(true)
})
