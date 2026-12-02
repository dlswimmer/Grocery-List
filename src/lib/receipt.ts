/** Helpers for receipt scanning: prices per item, price jumps, spend per month. */
import type { LearnedItem, Receipt } from '../types'
import { storeKey } from './text'

/** Price for one item from a receipt line ("2 @ 1.99" → 1.99). */
export function unitPrice(line: { price: number; quantity: number }): number {
  const q = line.quantity > 0 ? line.quantity : 1
  return Math.round((line.price / q) * 100) / 100
}

export interface PriceChange {
  up: boolean
  /** Dollars, always positive. */
  by: number
  pct: number
}

/** A change worth pointing out: at least 10¢ and 3%. */
export function priceChange(before: number | null | undefined, now: number): PriceChange | null {
  if (typeof before !== 'number' || before <= 0) return null
  const by = Math.round(Math.abs(now - before) * 100) / 100
  const pct = Math.round((by / before) * 100)
  if (by < 0.1 || pct < 3) return null
  return { up: now > before, by, pct }
}

/** The list store a receipt is from: the one being shopped, else the name read off the receipt. */
export function pickStore(stores: string[], current: string, read: string): string {
  if (current) return current
  const r = read.trim().toLowerCase()
  if (r) {
    const hit =
      stores.find((s) => storeKey(s) === r) ??
      stores.find((s) => r.includes(storeKey(s)) || storeKey(s).includes(r)) ??
      // "Kroger" / "King Soopers" style: first word matches
      stores.find((s) => storeKey(s).split(' ')[0] === r.split(' ')[0])
    if (hit) return hit
  }
  return stores[0] ?? ''
}

/** "2026-12" for a time, in local time. */
export function monthOf(at: number): string {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export interface MonthSpend {
  month: string
  total: number
  stores: { store: string; total: number; trips: number }[]
}

/** Spend per month and store, newest month first. */
export function monthlySpend(receipts: Receipt[], months = 6): MonthSpend[] {
  const byMonth = new Map<string, Map<string, { store: string; total: number; trips: number }>>()
  for (const r of receipts) {
    if (typeof r.total !== 'number' || typeof r.date !== 'number') continue
    const m = monthOf(r.date)
    const stores = byMonth.get(m) ?? new Map()
    byMonth.set(m, stores)
    const k = storeKey(r.store)
    const s = stores.get(k) ?? { store: r.store, total: 0, trips: 0 }
    s.total = Math.round((s.total + r.total) * 100) / 100
    s.trips++
    stores.set(k, s)
  }
  return [...byMonth.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, months)
    .map(([month, stores]) => {
      const list = [...stores.values()].sort((a, b) => b.total - a.total)
      return { month, stores: list, total: Math.round(list.reduce((n, s) => n + s.total, 0) * 100) / 100 }
    })
}

export interface Jump {
  name: string
  store: string
  before: number
  now: number
  change: PriceChange
  at: number
}

/** Items whose latest price at a store changed from the one before, in the last `days`. */
export function recentJumps(learned: LearnedItem[], stores: string[], now = Date.now(), days = 60): Jump[] {
  const label = new Map(stores.map((s) => [storeKey(s), s]))
  const out: Jump[] = []
  for (const l of learned) {
    for (const [k, log] of Object.entries(l.priceLog ?? {})) {
      const sorted = [...(log ?? [])].filter((x) => typeof x?.p === 'number').sort((a, b) => a.at - b.at)
      const last = sorted[sorted.length - 1]
      if (!last || now - last.at > days * 86_400_000) continue
      const prev = [...sorted].reverse().find((x) => x.p !== last.p)
      const change = prev ? priceChange(prev.p, last.p) : null
      if (prev && change) out.push({ name: l.name, store: label.get(k) ?? k, before: prev.p, now: last.p, change, at: last.at })
    }
  }
  return out.sort((a, b) => b.at - a.at)
}

/** Receipt id, so scanning the same receipt twice replaces it instead of counting it twice. */
export function receiptId(store: string, date: number, total: number | null): string {
  const d = new Date(date)
  const day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  const who = store.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'store'
  return total != null ? `${who}_${day}_${Math.round(total * 100)}` : `${who}_${day}_${Date.now()}`
}
