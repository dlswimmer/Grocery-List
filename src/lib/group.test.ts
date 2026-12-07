import { describe, expect, it } from 'vitest'
import { groupItems } from './group'
import type { Item } from '../types'

const item = (name: string, category: string, aisle = ''): Item => ({
  id: name, name, category, aisle, store: '', quantity: '', note: '', checked: false, addedBy: 'u',
})

describe('groupItems', () => {
  const items = [
    item('Ice cream', 'Frozen'),
    item('Bananas', 'Produce'),
    item('Milk', 'Dairy & Eggs', '12'),
    item('Cereal', 'Breakfast & Cereal', '3'),
  ]
  it('orders known aisles numerically, then categories in store order', () => {
    expect(groupItems(items, 'aisle').map((g) => g.label)).toEqual([
      'Aisle 3', 'Aisle 12', 'Produce', 'Frozen',
    ])
  })
  it('merges an aisle named like a category into that group', () => {
    const labels = groupItems([item('Bananas', 'Produce', 'Produce'), item('Limes', 'Produce')], 'aisle').map((g) => g.label)
    expect(labels).toEqual(['Produce'])
  })
  it('sorts lettered aisles naturally', () => {
    const labels = groupItems(
      [item('a', 'Other', 'A20'), item('b', 'Other', 'A9'), item('c', 'Other', '3'), item('d', 'Other', 'B4')],
      'aisle',
    ).map((g) => g.label)
    expect(labels).toEqual(['Aisle 3', 'Aisle A9', 'Aisle A20', 'Aisle B4'])
  })
  it('follows a custom walking order', () => {
    const labels = groupItems(
      [item('Ice cream', 'Frozen'), item('Bananas', 'Produce'), item('Bread', 'Bakery')],
      'aisle',
      ['Frozen', 'Produce'],
    ).map((g) => g.label)
    expect(labels).toEqual(['Frozen', 'Produce', 'Bakery'])
  })
  it('follows a learned walking order, keeping new sections near their neighbors', () => {
    const labels = groupItems(
      [item('Chips', 'Snacks', '25'), item('Pepperoni', 'Deli', '101'), item('Peas', 'Produce', '105'), item('Soda', 'Beverages', '30')],
      'aisle',
      undefined,
      ['Aisle 105', 'Aisle 101', 'Aisle 25'],
    ).map((g) => g.label)
    expect(labels).toEqual(['Aisle 105', 'Aisle 101', 'Aisle 25', 'Aisle 30'])
  })
  it('ignores aisles in category mode', () => {
    expect(groupItems(items, 'category').map((g) => g.label)).toEqual([
      'Produce', 'Dairy & Eggs', 'Breakfast & Cereal', 'Frozen',
    ])
  })
})

describe('placeItems', () => {
  const it2 = (name: string, category: string) => ({ id: name, name, category, store: '', aisle: '', quantity: '', note: '', checked: false, addedBy: '' })
  it('splits a section when its items are in different spots', async () => {
    const { groupItems, placeItems } = await import('./group')
    const groups = groupItems([it2('Apples', 'Produce'), it2('Bananas', 'Produce'), it2('Milk', 'Dairy & Eggs')], 'category')
    const places: Record<string, number> = { Apples: 0, Milk: 0.5, Bananas: 1 }
    const out = placeItems(groups, (i) => places[i.name])
    expect(out.map((g) => [g.label, g.items.map((i) => i.name)])).toEqual([
      ['Produce', ['Apples']],
      ['Dairy & Eggs', ['Milk']],
      ['Produce', ['Bananas']],
    ])
  })
})
