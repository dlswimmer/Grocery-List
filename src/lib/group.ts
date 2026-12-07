import { categoryRank } from '../data/categories'
import type { Item } from '../types'
import { orderByPosition } from './walk'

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

/** The section an item is listed under: its aisle ("Aisle 25"), or its category. */
export function sectionOf(item: Pick<Item, 'aisle' | 'category'>, mode: GroupMode): string {
  if (mode === 'aisle' && item.aisle) return /^[A-Z]?\d/i.test(item.aisle) ? `Aisle ${item.aisle}` : item.aisle
  return item.category
}

/**
 * Put sections you've learned the order of in that order. Sections not learned
 * yet stay next to the section they'd follow by default.
 */
function applyLearned<T extends { label: string }>(groups: T[], learned: string[]): T[] {
  const pos = new Map(learned.map((l, i) => [l.toLowerCase(), i]))
  let anchor = -1
  const keyed = groups.map((g, i) => {
    const p = pos.get(g.label.toLowerCase())
    if (p !== undefined) anchor = p
    return { g, k: p ?? anchor + 0.5, i }
  })
  return keyed.sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.g)
}

/**
 * Group unchecked items for walking the store. In aisle mode, items with a
 * known aisle come first in aisle order; the rest fall back to category order.
 */
export function groupItems(items: Item[], mode: GroupMode, order?: string[], learned?: string[]): Group[] {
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
      label = sectionOf(item, mode)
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
  const sorted = [...groups.values()]
    .sort(
      (a, b) =>
        a.sort[0] - b.sort[0] ||
        a.sort[1] - b.sort[1] ||
        a.sort[2].localeCompare(b.sort[2], undefined, { numeric: true }),
    )
    .map(({ sort: _sort, ...g }) => g)
  return learned?.length ? applyLearned(sorted, learned) : sorted
}

/**
 * Reorder items by their own place in the store (learned from trips or set by
 * hand), starting from the section order. Items without a place stay where the
 * section order puts them. A section is split when its items are in different
 * spots, so its heading can show up more than once.
 */
export function placeItems(groups: Group[], position: (i: Item) => number | undefined): Group[] {
  const flat = groups.flatMap((g) => g.items.map((item) => ({ item, label: g.label })))
  if (!flat.some((f) => position(f.item) !== undefined)) return groups
  const ordered = orderByPosition(flat, (f) => position(f.item))
  const out: Group[] = []
  for (const { item: f } of ordered) {
    const last = out[out.length - 1]
    if (last && last.label === f.label) last.items.push(f.item)
    else out.push({ key: `g:${f.label.toLowerCase()}#${out.length}`, label: f.label, items: [f.item] })
  }
  return out
}
