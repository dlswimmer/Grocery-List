import { BUILT_IN_CATALOG } from '../data/catalog'
import { DEFAULT_CATEGORY } from '../data/categories'
import type { LearnedItem } from '../types'
import { itemKey, storeKey } from './text'

export interface Suggestion {
  name: string
  category: string
  /** Aisle at the store being shopped, if known. */
  aisle: string
  /** Store the item is usually bought at ("" = any). */
  store: string
  /** Last price paid at the store being shopped, if known. */
  price: number | null
  learned: boolean
  /** Not in the app's built-in list: someone on this list added it. */
  custom: boolean
}

/** Combine the built-in catalog with what this list has learned. Learned entries win. */
export function buildIndex(learned: LearnedItem[], store: string): Suggestion[] {
  const byKey = new Map<string, Suggestion & { score: number }>()
  for (const { name, category, common } of BUILT_IN_CATALOG) {
    // Everyday items rank just above the long tail; anything learned (score ≥ 1) ranks above both.
    const score = common ? 0.5 : 0
    byKey.set(itemKey(name), { name, category, aisle: '', store: '', price: null, learned: false, custom: false, score })
  }
  for (const l of learned) {
    const custom = !byKey.has(itemKey(l.name)) || byKey.get(itemKey(l.name))!.custom
    byKey.set(itemKey(l.name), {
      name: l.name,
      category: l.category || DEFAULT_CATEGORY,
      aisle: store ? (l.aisles?.[storeKey(store)] ?? '') : '',
      store: l.store ?? '',
      price: store ? (l.prices?.[storeKey(store)] ?? null) : null,
      learned: true,
      custom,
      score: l.useCount ?? 1,
    })
  }
  return [...byKey.values()]
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .map(({ score: _score, ...s }) => s)
}

/**
 * Rank suggestions for what's been typed: whole-name prefix first, then a word
 * prefix ("milk" → "Almond milk"), then anywhere, then likely typos
 * ("avacado" → "Avocados"). Within each tier the
 * index order (most-used learned items first) is kept.
 */
export function suggest(index: Suggestion[], query: string, limit = 6): Suggestion[] {
  const q = itemKey(query)
  if (!q) return []
  const tiers: Suggestion[][] = [[], [], [], []]
  for (const s of index) {
    const k = itemKey(s.name)
    if (k === q) tiers[0].unshift(s)
    else if (k.startsWith(q)) tiers[0].push(s)
    else if (k.split(' ').some((w) => w.startsWith(q))) tiers[1].push(s)
    else if (q.length >= 3 && k.includes(q)) tiers[2].push(s)
    else if (q.length >= 4 && isTypo(q, k)) tiers[3].push(s)
  }
  return tiers.flat().slice(0, limit)
}

/** Best guess at a category for a name nobody has entered before. */
export function guessCategory(index: Suggestion[], name: string): string {
  const exact = index.find((s) => itemKey(s.name) === itemKey(name))
  if (exact) return exact.category
  // Match the longest ending first: "sugar snap peas" → "Snap peas" (Produce)
  // before "peas" alone would pick "Frozen peas".
  const words = itemKey(name).split(' ')
  for (let i = 0; i < words.length; i++) {
    const tail = words.slice(i).join(' ')
    const exactTail = index.find((s) => itemKey(s.name) === tail)
    if (exactTail) return exactTail.category
  }
  for (let i = 0; i < words.length; i++) {
    const tail = words.slice(i).join(' ')
    const hit = index.find((s) => itemKey(s.name).endsWith(` ${tail}`))
    if (hit) return hit.category
  }
  return DEFAULT_CATEGORY
}

/** Close enough to be a typo of the whole name or one of its words. */
function isTypo(q: string, key: string): boolean {
  const max = q.length >= 7 ? 2 : 1
  return [key, ...key.split(' ')].some((w) => Math.abs(w.length - q.length) <= max && distance(q, w) <= max)
}

/** Levenshtein edit distance. */
export function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}
