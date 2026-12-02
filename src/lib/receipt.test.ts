import { describe, expect, it } from 'vitest'
import { monthlySpend, pickStore, priceChange, receiptId, recentJumps, unitPrice } from './receipt'
import type { LearnedItem, Receipt } from '../types'

const r = (store: string, date: string, total: number): Receipt => ({
  id: date, store, date: new Date(`${date}T12:00:00`).getTime(), total, items: [], scannedBy: 'u',
})

describe('receipt helpers', () => {
  it('works out the price of one', () => {
    expect(unitPrice({ price: 3.98, quantity: 2 })).toBe(1.99)
    expect(unitPrice({ price: 2.5, quantity: 0 })).toBe(2.5)
  })

  it('flags only real price changes', () => {
    expect(priceChange(3.48, 3.98)).toEqual({ up: true, by: 0.5, pct: 14 })
    expect(priceChange(3.98, 3.48)?.up).toBe(false)
    expect(priceChange(3.48, 3.52)).toBeNull()
    expect(priceChange(undefined, 3)).toBeNull()
  })

  it('picks the store', () => {
    const stores = ['Costco', 'Walmart', 'King Soopers']
    expect(pickStore(stores, 'Walmart', 'Costco Wholesale')).toBe('Walmart')
    expect(pickStore(stores, '', 'COSTCO WHOLESALE')).toBe('Costco')
    expect(pickStore(stores, '', 'Walmart Supercenter')).toBe('Walmart')
    expect(pickStore(stores, '', 'King Soopers #123')).toBe('King Soopers')
    expect(pickStore(stores, '', '')).toBe('Costco')
  })

  it('adds up spend per month and store', () => {
    const m = monthlySpend([r('Costco', '2026-11-03', 100), r('Costco', '2026-11-20', 50.5), r('Walmart', '2026-11-10', 20), r('Costco', '2026-12-01', 10)])
    expect(m.map((x) => x.month)).toEqual(['2026-12', '2026-11'])
    expect(m[1]).toEqual({
      month: '2026-11',
      total: 170.5,
      stores: [
        { store: 'Costco', total: 150.5, trips: 2 },
        { store: 'Walmart', total: 20, trips: 1 },
      ],
    })
  })

  it('finds recent price jumps', () => {
    const now = Date.now()
    const l = (name: string, log: [number, number][]): LearnedItem => ({
      key: name, name, category: 'Other', aisles: {}, useCount: 0,
      priceLog: { walmart: log.map(([p, d]) => ({ p, at: now - d * 86_400_000 })) },
    })
    const j = recentJumps([l('Milk', [[3.48, 30], [3.48, 20], [3.98, 1]]), l('Eggs', [[3, 5], [3, 1]]), l('Old', [[1, 200], [2, 100]])], ['Walmart'], now)
    expect(j).toHaveLength(1)
    expect(j[0]).toMatchObject({ name: 'Milk', store: 'Walmart', before: 3.48, now: 3.98 })
  })

  it('gives the same id to the same receipt', () => {
    const at = new Date('2026-12-01T15:00:00').getTime()
    expect(receiptId('King Soopers', at, 42.1)).toBe('king-soopers_20261201_4210')
  })
})
