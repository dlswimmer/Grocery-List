import { describe, expect, it } from 'vitest'
import { usableAisle } from './text'

describe('usableAisle', () => {
  it('keeps aisles, departments and names', () => {
    expect(usableAisle('22')).toBe('22')
    expect(usableAisle('105')).toBe('105')
    expect(usableAisle('Deli/Bake')).toBe('Deli/Bake')
    expect(usableAisle('A12')).toBe('A12')
  })
  it('drops bin numbers', () => {
    expect(usableAisle('353')).toBe('')
    expect(usableAisle(undefined)).toBe('')
  })
})
