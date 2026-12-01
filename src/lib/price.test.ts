import { describe, expect, it } from 'vitest'
import { estimateTotal, formatPrice, parsePrice, quantityCount } from './price'
import type { Item } from '../types'

const item = (price: number | null, quantity = ''): Item => ({
  id: String(Math.random()), name: 'x', category: 'Other', store: '', aisle: '', quantity, note: '',
  checked: false, addedBy: 'u', price,
})

describe('price helpers', () => {
  it('parses typed prices', () => {
    expect(parsePrice('$3.49')).toBe(3.49)
    expect(parsePrice('3,5')).toBe(3.5)
    expect(parsePrice('')).toBeNull()
    expect(parsePrice('abc')).toBeNull()
  })
  it('reads a count from the quantity', () => {
    expect(quantityCount('3')).toBe(3)
    expect(quantityCount('2 cans')).toBe(2)
    expect(quantityCount('')).toBe(1)
  })
  it('totals priced items only, times quantity', () => {
    expect(estimateTotal([item(2.5, '2'), item(1), item(null)])).toEqual({ total: 6, priced: 2 })
  })
  it('formats dollars', () => expect(formatPrice(6)).toBe('$6.00'))
})
