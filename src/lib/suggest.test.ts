import { describe, expect, it } from 'vitest'
import { buildIndex, guessCategory, suggest } from './suggest'
import { parseEntry, itemKey } from './text'
import type { LearnedItem } from '../types'

const learned: LearnedItem[] = [
  { key: 'milk', name: 'Milk', category: 'Dairy & Eggs', aisles: { costco: '12' }, useCount: 5 },
  { key: 'mango salsa', name: 'Mango salsa', category: 'Deli', aisles: {}, useCount: 2 },
]

describe('suggest', () => {
  it('puts prefix matches first and includes the learned aisle for the store', () => {
    const index = buildIndex(learned, 'Costco')
    const results = suggest(index, 'mil')
    expect(results[0]).toMatchObject({ name: 'Milk', aisle: '12', learned: true, custom: false })
  })

  it('matches on word prefixes', () => {
    const names = suggest(buildIndex([], ''), 'milk', 10).map((s) => s.name)
    expect(names).toContain('Almond milk')
    expect(names[0]).toBe('Milk')
  })

  it('ranks frequently used learned items ahead of the built-in catalog', () => {
    const names = suggest(buildIndex(learned, ''), 'ma').map((s) => s.name)
    expect(names[0]).toBe('Mango salsa')
    expect(names).toContain('Mangoes')
  })

  it('has no aisle when no store is picked', () => {
    expect(suggest(buildIndex(learned, ''), 'milk')[0].aisle).toBe('')
  })

  it('has no aisle when the store differs', () => {
    expect(suggest(buildIndex(learned, 'Target'), 'milk')[0].aisle).toBe('')
  })

  it('returns nothing for empty input', () => {
    expect(suggest(buildIndex([], ''), '  ')).toEqual([])
  })
})

describe('guessCategory', () => {
  const index = buildIndex([], '')
  it('uses the exact catalog entry', () => expect(guessCategory(index, 'bananas')).toBe('Produce'))
  it('falls back to the last word', () =>
    expect(guessCategory(index, 'organic baby spinach')).toBe('Produce'))
  it('defaults to Other', () => expect(guessCategory(index, 'xyzzy')).toBe('Other'))
  it('prefers the longest matching ending', () => {
    expect(guessCategory(index, 'Sugar Snap Peas')).toBe('Produce')
    expect(guessCategory(index, 'frozen peas')).toBe('Frozen')
  })
})

describe('parseEntry', () => {
  it('splits a leading quantity', () =>
    expect(parseEntry('2 milk')).toEqual({ quantity: '2', name: 'Milk' }))
  it('keeps units', () =>
    expect(parseEntry('1.5 lb ground beef')).toEqual({ quantity: '1.5 lb', name: 'Ground beef' }))
  it('drops an x', () => expect(parseEntry('3x eggs')).toEqual({ quantity: '3', name: 'Eggs' }))
  it('leaves names without a quantity alone', () =>
    expect(parseEntry('7up')).toEqual({ quantity: '', name: '7up' }))
})

describe('itemKey', () => {
  it('treats plurals and case as the same item', () => {
    expect(itemKey('Avocados')).toBe(itemKey('avocado'))
    expect(itemKey('Tomatoes')).toBe(itemKey('tomato'))
    expect(itemKey('Strawberries')).toBe(itemKey('strawberry'))
    expect(itemKey('Peaches')).toBe(itemKey('peach'))
    expect(itemKey('Hummus')).toBe('hummus')
    expect(itemKey('Swiss cheese')).toBe('swiss cheese')
  })
  it('is safe for Firestore ids', () => expect(itemKey(' Jalapeños / Peppers ')).toBe('jalapeno pepper'))
})
