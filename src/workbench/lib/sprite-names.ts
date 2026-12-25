// Atlas JSON order is arbitrary. Keep numeric suffixes in natural order in both grids.
const compareSpriteNames = new Intl.Collator(undefined, { numeric: true }).compare

export function sortedSpriteNames(names: Iterable<string>) {
  return [...names].sort(compareSpriteNames)
}
