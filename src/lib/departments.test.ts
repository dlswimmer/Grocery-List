import { describe, expect, it } from 'vitest'
import { sameSection, sectionNumbers } from './departments'

const ks = (category: string, aisle: string) => ({ category, aisles: { 'king soopers': aisle } })

describe('sectionNumbers', () => {
  const numbers = sectionNumbers(
    [ks('Produce', '105'), ks('Produce', '105'), ks('Produce', 'Produce'), ks('Beverages', '105'), ks('Snacks', '25'), ks('Snacks', '27')],
    'King Soopers',
  )
  it('finds the number most of a section shares', () => expect(numbers.get('Produce')).toBe('105'))
  it('skips sections with no clear number', () => expect(numbers.has('Snacks')).toBe(false))
  it('shows a bare section name as that number', () => {
    expect(sameSection('Produce', 'Produce', numbers)).toBe('105')
    expect(sameSection('14', 'Produce', numbers)).toBe('14')
    expect(sameSection('Deli 7', 'Deli', numbers)).toBe('Deli 7')
    expect(sameSection('Bakery', 'Bakery', numbers)).toBe('Bakery')
  })
})
