import { describe, expect, it } from 'vitest'
import { photoName, tagFitsItem } from './photoMatch'

const item = (name: string, checked = false) => ({ name, checked })

describe('photoName', () => {
  it('uses the specific item when the tag names that variety', () => {
    expect(photoName({ name: 'Apples', brand: 'Granny Smith' }, [item('Granny Smith Apples')], [])).toBe(
      'Granny Smith Apples',
    )
  })
  it('matches a plain tag to the more specific item on the list', () => {
    expect(photoName({ name: 'Apples', brand: '' }, [item('Granny Smith Apples')], [])).toBe('Granny Smith Apples')
  })
  it("doesn't match a different variety", () => {
    expect(photoName({ name: 'Apples', brand: 'Honeycrisp' }, [item('Granny Smith Apples')], ['Apples'])).toBe('Apples')
  })
  it('falls back to the general item', () => {
    expect(photoName({ name: 'Apples', brand: 'Granny Smith' }, [item('Apples')], [])).toBe('Apples')
  })
  it('prefers the list over history', () => {
    expect(photoName({ name: 'Apples', brand: 'Granny Smith' }, [item('Apples')], ['Granny Smith Apples'])).toBe(
      'Apples',
    )
  })
  it('uses the specific name from history when nothing is on the list', () => {
    expect(photoName({ name: 'Apples', brand: 'Granny Smith' }, [], ['Apples', 'Granny Smith Apples'])).toBe(
      'Granny Smith Apples',
    )
  })
  it("doesn't guess between two specific items", () => {
    expect(photoName({ name: 'Apples', brand: '' }, [item('Gala Apples'), item('Fuji Apples')], [])).toBe('Apples')
  })
  it('handles brands the same way', () => {
    expect(photoName({ name: 'Tortilla Chips', brand: 'Tostitos Scoops' }, [item('Scoops Tortilla Chips')], [])).toBe(
      'Scoops Tortilla Chips',
    )
  })
})

import { noteFor } from './photoMatch'
describe('noteFor', () => {
  it('drops words already in the name', () => {
    expect(noteFor('Granny Smith', 'Granny Smith Apples')).toBe('')
    expect(noteFor('Tostitos Scoops', 'Scoops Tortilla Chips')).toBe('Tostitos')
    expect(noteFor('Tostitos Scoops', 'Tortilla Chips')).toBe('Tostitos Scoops')
  })
  it("doesn't use history for a more specific kind", () => {
    expect(photoName({ name: 'Milk', brand: '' }, [], ['Milk', 'Chocolate milk'])).toBe('Milk')
  })
})

describe('tagFitsItem', () => {
  const tag = (name: string, brand = '', code = '') => ({ name, brand, code })
  it.each([
    ['Granny Smith Apples', 'Kroger', 'Granny Smith apples'],
    ['Celery Sticks', '', 'Celery'],
    ['Baby Spinach', 'Simple Truth Organic', 'Spinach'],
    ['Pepperoni Crackers', 'Private Selection', 'Pepperoni'],
    ['Chicken Bone Broth', 'Simple Truth Organic Unsalted', 'No salt chicken bone broth'],
    ['Granola Bars', 'Clif Kid Zbar', 'Breakfast bars'],
    ['Sausage Egg & Cheese Croissant Sandwiches', 'Kroger', 'Breakfast Sandwiches'],
    ['Cheddar Crackers', 'Pepperidge Farm Goldfish Whole Grain Cheddar', 'Goldfish'],
    ['Plain Nonfat Greek Yogurt', '', 'Greek yogurt'],
  ])('%s fits %s', (name, brand, item) => {
    expect(tagFitsItem(tag(name, brand), { name: item })).toBe(true)
  })
  it('catches a different product', () => {
    expect(tagFitsItem(tag('Penne Pasta', 'Barilla Protein+ Penne'), { name: 'Rotini' })).toBe(false)
    expect(tagFitsItem(tag('Honeycrisp Apples'), { name: 'Bananas' })).toBe(false)
  })
  it('trusts a barcode the item already has', () => {
    expect(tagFitsItem(tag('Pasta', '', '123'), { name: 'Rotini', barcode: '123' })).toBe(true)
  })
})
