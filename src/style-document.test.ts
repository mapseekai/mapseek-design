import { expect, it } from 'vitest'
import { assertStyleDocument } from './style-document'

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
