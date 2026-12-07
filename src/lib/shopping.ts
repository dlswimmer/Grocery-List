import type { Shopper } from '../types'

/** How long after their last check-off someone still counts as shopping. */
export const SHOPPING_FRESH = 20 * 60 * 1000

/** Others on the list who are in a store right now, e.g. "Sarah is shopping at Costco". */
export function shoppersNow(shopping: Record<string, Shopper> | undefined, me: string, now: number): Shopper[] {
  return Object.entries(shopping ?? {})
    .filter(([uid, s]) => uid !== me && s && typeof s.at === 'number' && now - s.at < SHOPPING_FRESH)
    .map(([, s]) => s)
    .sort((a, b) => b.at - a.at)
}
