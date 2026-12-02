import { describe, expect, it } from 'vitest'
import { formatTripLog } from './tripLog'

describe('formatTripLog', () => {
  it('writes one line per entry', () => {
    const out = formatTripLog([{ ev: 'check', t: 0, store: 'Costco', by: 'u1', name: 'Apples' }], { u1: 'David' })
    expect(out).toMatch(/@Costco David check \{"name":"Apples"\}$/)
  })
})
