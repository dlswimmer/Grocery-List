import { categoryRank } from '../data/categories'
import type { Item } from '../types'

export type GroupMode = 'aisle' | 'category'

export interface Group {
  key: string
  label: string
  items: Item[]
}

/** Plain numbers first in numeric order, then labels like A9, A20, B4, then names. */
function aisleSortKey(aisle: string): [number, string] {
  const n = Number(aisle)
  return [Number.isNaN(n) ? Infinity : n, aisle.toLowerCase()]
}

/**
 * Group unchecked items for walking the store. In aisle mode, items with a
 * known aisle come first in aisle order; the rest fall back to category order.
 */
export function groupItems(items: Item[], mode: GroupMode, order?: string[]): Group[] {
  const rank = (c: string) => {
    const i = order?.indexOf(c) ?? -1
    return i === -1 ? (order?.length ?? 0) + categoryRank(c) : i
  }
  const groups = new Map<string, Group & { sort: [number, number, string] }>()
  for (const item of items) {
    let key: string, label: string, sort: [number, number, string]
    if (mode === 'aisle' && item.aisle) {
      const [n, s] = aisleSortKey(item.aisle)
      key = `g:${item.aisle.toLowerCase()}`
      label = /^[A-Z]?\d/i.test(item.aisle) ? `Aisle ${item.aisle}` : item.aisle
      sort = [0, n, s]
    } else {
      key = `g:${item.category.toLowerCase()}`
      label = item.category
      sort = [1, rank(item.category), item.category]
    }
    // An aisle named like a category ("Produce") shares that category's group.
    if (!groups.has(key)) groups.set(key, { key, label, items: [], sort })
    groups.get(key)!.items.push(item)
  }
  return [...groups.values()]
    .sort(
      (a, b) =>
        a.sort[0] - b.sort[0] ||
        a.sort[1] - b.sort[1] ||
        a.sort[2].localeCompare(b.sort[2], undefined, { numeric: true }),
    )
    .map(({ sort: _sort, ...g }) => g)
}
