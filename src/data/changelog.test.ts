import { describe, expect, it } from 'vitest'
import { CHANGELOG, newer } from '../data/changelog'

describe('versions', () => {
  it('compares numbers, not text', () => {
    expect(newer('1.10', '1.9')).toBe(true)
    expect(newer('1.7', '1.7')).toBe(false)
    expect(newer('1.6', '1.7')).toBe(false)
  })
  it('the changelog is newest first with unique versions', () => {
    for (let i = 1; i < CHANGELOG.length; i++) expect(newer(CHANGELOG[i - 1].version, CHANGELOG[i].version)).toBe(true)
  })
})
