import { describe, expect, it } from 'vitest'
import { BUILT_IN_CATALOG } from '../data/catalog'
import { parseSpoken } from './voice'

const names = BUILT_IN_CATALOG.map((c) => c.name)
const just = (t: string) => parseSpoken(t, names).map((s) => (s.quantity ? `${s.quantity} ${s.name}` : s.name))

describe('parseSpoken', () => {
  it('splits on commas and "and"', () => {
    expect(just('milk, eggs, and bread')).toEqual(['Milk', 'Eggs', 'Bread'])
  })
  it('splits known names even without commas', () => {
    expect(just('milk eggs and bread')).toEqual(['Milk', 'Eggs', 'Bread'])
    expect(just('bananas peanut butter apples')).toEqual(['Bananas', 'Peanut butter', 'Apples'])
  })
  it('keeps names that have "and" in them', () => {
    expect(just('half and half and mac and cheese')).toEqual(['Half and half', 'Mac and cheese'])
  })
  it('keeps longer known names whole', () => {
    expect(just('chocolate chip cookies and milk')).toEqual(['Chocolate chip cookies', 'Milk'])
  })
  it('reads quantities', () => {
    expect(just('two gallons of milk and a dozen eggs and 3 avocados')).toEqual(['2 gal Milk', '12 Eggs', '3 Avocados'])
  })
  it('keeps unknown things together and drops filler', () => {
    expect(just('I need some zorbleberry jam and milk')).toEqual(['Zorbleberry jam', 'Milk'])
  })
  it('drops repeats', () => expect(just('milk and milk')).toEqual(['Milk']))
})
