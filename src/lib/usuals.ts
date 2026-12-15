import type { LearnedItem } from '../types'
import { rhythm } from './history'
import { itemKey, storeKey } from './text'

export interface UsualRow {
  item: LearnedItem
  key: string
  /** You usually buy it about now. */
  due: boolean
  /** Typical days between purchases, once there's enough history. */
  everyDays: number | null
  /** Days since it was last checked off. */
  lastDays: number | null
  /** Times it's been added to the list. */
  count: number
  /** Aisle at the store being shopped, if known. */
  aisle: string
  /** Last price at the store being shopped, if known. */
  price: number | null
  onList: boolean
  atHome: boolean
}

/**
 * Everything this list buys again and again (added twice or more, or on a
 * rhythm), for the Usuals sheet: things about due first, then the most bought.
 * Things already on the list or at home stay in, marked, so rows don't jump
 * around as they're added.
 */
export function usualRows(
  learned: LearnedItem[],
  { store, onList, atHome, now = Date.now() }: { store: string; onList: Set<string>; atHome: Set<string>; now?: number },
): UsualRow[] {
  const sk = store ? storeKey(store) : ''
  return learned
    .filter((l) => !store || !l.store || storeKey(l.store) === sk)
    .map((l): UsualRow => {
      const r = rhythm(l.boughtAt, now)
      const key = itemKey(l.name)
      return {
        item: l,
        key,
        due: r?.due ?? false,
        everyDays: r?.everyDays ?? null,
        lastDays: r?.lastDays ?? null,
        count: l.useCount ?? 0,
        aisle: sk ? (l.aisles?.[sk] ?? '') : '',
        price: sk ? (l.prices?.[sk] ?? null) : null,
        onList: onList.has(key),
        atHome: atHome.has(key),
      }
    })
    .filter((r) => r.due || r.count >= 2)
    .sort((a, b) => Number(b.due) - Number(a.due) || b.count - a.count || a.item.name.localeCompare(b.item.name))
}

/** Rows whose name or category match what's typed. */
export function filterUsuals(rows: UsualRow[], query: string): UsualRow[] {
  const q = itemKey(query)
  if (!q) return rows
  return rows.filter((r) => r.key.includes(q) || itemKey(r.item.category).includes(q))
}
