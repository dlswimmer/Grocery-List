import { describe, expect, it } from 'vitest'
import type { LearnedItem } from '../types'
import { itemKey } from './text'
import { filterUsuals, usualRows } from './usuals'

const DAY = 24 * 60 * 60 * 1000
const now = Date.UTC(2026, 11, 15)
const ago = (...days: number[]) => days.map((d) => now - d * DAY)
const item = (name: string, extra: Partial<LearnedItem> = {}): LearnedItem => ({
  key: name.toLowerCase(),
  name,
  category: 'Dairy',
  aisles: {},
  useCount: 2,
  ...extra,
})

describe('usualRows', () => {
  const learned = [
    item('Eggs', { useCount: 5, aisles: { 'king soopers': '12' }, prices: { 'king soopers': 3.5 } }),
    item('Milk', { useCount: 3, boughtAt: ago(22, 15, 8) }),
    item('Saffron', { useCount: 1 }),
    item('Paper towels', { useCount: 4, store: 'Costco', category: 'Household' }),
  ]
  const opts = { store: 'King Soopers', onList: new Set([itemKey('Eggs')]), atHome: new Set<string>(), now }

  it('puts things about due first, then the most bought', () =>
    expect(usualRows(learned, opts).map((r) => r.item.name)).toEqual(['Milk', 'Eggs']))
  it('leaves out one-offs and other stores', () => {
    const names = usualRows(learned, { ...opts, store: '' }).map((r) => r.item.name)
    expect(names).toContain('Paper towels')
    expect(names).not.toContain('Saffron')
  })
  it('keeps things on the list, marked', () => {
    const eggs = usualRows(learned, opts).find((r) => r.item.name === 'Eggs')!
    expect(eggs).toMatchObject({ onList: true, aisle: '12', price: 3.5 })
  })
  it('knows the rhythm', () =>
    expect(usualRows(learned, opts)[0]).toMatchObject({ due: true, everyDays: 7, lastDays: 8 }))
})

describe('filterUsuals', () => {
  const rows = usualRows([item('Eggs'), item('Paper towels', { category: 'Household' })], {
    store: '',
    onList: new Set(),
    atHome: new Set(),
    now,
  })
  it('matches name or category', () => {
    expect(filterUsuals(rows, 'egg').map((r) => r.item.name)).toEqual(['Eggs'])
    expect(filterUsuals(rows, 'house').map((r) => r.item.name)).toEqual(['Paper towels'])
    expect(filterUsuals(rows, '')).toHaveLength(2)
  })
})
