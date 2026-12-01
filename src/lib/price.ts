import type { Item, PricePoint } from '../types'

/** How many of an item a quantity means: "3" → 3, "2 cans" → 2, "1.5 lb" → 1.5, "" → 1. */
export function quantityCount(quantity: string): number {
  const m = quantity.trim().match(/^(\d+(?:\.\d+)?)/)
  const n = m ? parseFloat(m[1]) : 1
  return n > 0 ? n : 1
}

/** Parse what someone typed into a price box: "$3.49", "3,49", "3" → number; "" → null. */
export function parsePrice(text: string): number | null {
  const cleaned = text.replace(/[$\s]/g, '').replace(',', '.')
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null
}

export function formatPrice(n: number): string {
  return `$${n.toFixed(2)}`
}

/** Sum of price × quantity for items that have a price, and how many do. */
export function estimateTotal(items: Item[]): { total: number; priced: number } {
  let total = 0
  let priced = 0
  for (const i of items) {
    if (typeof i.price !== 'number') continue
    total += i.price * quantityCount(i.quantity)
    priced++
  }
  return { total: Math.round(total * 100) / 100, priced }
}

/**
 * Price changes, newest first: repeats of the same price collapse into the
 * first time it was seen.
 */
export function priceChanges(log: PricePoint[] | undefined, limit = 6): PricePoint[] {
  const sorted = [...(log ?? [])].filter((x) => typeof x?.p === 'number').sort((a, b) => a.at - b.at)
  const changes: PricePoint[] = []
  for (const x of sorted) if (changes[changes.length - 1]?.p !== x.p) changes.push(x)
  return changes.reverse().slice(0, limit)
}
