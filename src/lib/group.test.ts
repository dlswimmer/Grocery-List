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
  it('ignores aisles in category mode', () => {
    expect(groupItems(items, 'category').map((g) => g.label)).toEqual([
      'Produce', 'Dairy & Eggs', 'Breakfast & Cereal', 'Frozen',
    ])
  })
})
