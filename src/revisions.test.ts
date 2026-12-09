import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec'
import { expect, it } from 'vitest'
import { RevisionStore } from './revisions'

it('keeps document identity and closes the redo path after a new edit', () => {
  const original: StyleSpecification & { id: string } = { id: 'map-1', version: 8, sources: {}, layers: [] }
  const edit = { ...original, name: 'Roads' }
  const replacement = { ...original, name: 'Buildings' }
  const history = new RevisionStore([original])

  history.addRevision(edit)
  expect(history.undo()).toEqual(original)
  expect(history.redo()).toEqual(edit)
  expect(history.undo()).toEqual(original)
  history.addRevision(replacement)
  expect(history.redo()).toEqual(replacement)
  expect(history.latest?.id).toBe('map-1')
})

it('leaves an empty history empty when navigating', () => {
  const history = new RevisionStore()
  expect(history.undo()).toBeUndefined()
  expect(history.redo()).toBeUndefined()
})
