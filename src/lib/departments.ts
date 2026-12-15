import { storeKey } from './text'

/**
 * Kroger gives some produce the aisle "105" and some just "Produce", which is
 * the same place at Flying Horse. For each section, the number most of its
 * items share at this store, so a bare section name can show that number.
 */
export function sectionNumbers(
  learned: { category?: string; aisles?: Record<string, string> }[],
  store: string,
): Map<string, string> {
  const key = storeKey(store)
  const counts = new Map<string, Map<string, number>>()
  for (const l of learned) {
    const aisle = l.aisles?.[key]?.trim()
    if (!l.category || !aisle || !/^\d+$/.test(aisle)) continue
    const byAisle = counts.get(l.category) ?? new Map<string, number>()
    byAisle.set(aisle, (byAisle.get(aisle) ?? 0) + 1)
    counts.set(l.category, byAisle)
  }
  const out = new Map<string, string>()
  for (const [category, byAisle] of counts) {
    const [top, n] = [...byAisle].sort((a, b) => b[1] - a[1])[0]
    const total = [...byAisle.values()].reduce((a, b) => a + b, 0)
    // Only when one number clearly is that section (most of its items).
    if (n >= 2 && n / total > 0.5) out.set(category, top)
  }
  return out
}

/** "Produce" for a Produce item → "105" when that's where the rest of produce is. */
export function sameSection(aisle: string, category: string, numbers: Map<string, string>): string {
  const a = aisle.trim()
  if (!a || /\d/.test(a)) return aisle
  const first = category.toLowerCase().split(/[^a-z]+/)[0]
  if (a.toLowerCase() !== category.toLowerCase() && a.toLowerCase() !== first) return aisle
  return numbers.get(category) ?? aisle
}
