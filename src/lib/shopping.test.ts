import { describe, expect, it } from 'vitest'
import { SHOPPING_FRESH, shoppersNow } from './shopping'

describe('shoppersNow', () => {
  it('shows others who checked something off recently, not you', () => {
    const now = 1_000_000_000
    const shopping = {
      me: { name: 'David', store: 'Costco', at: now },
      wife: { name: 'Sam', store: 'Walmart', at: now - 60_000 },
      old: { name: 'Pat', store: 'Costco', at: now - SHOPPING_FRESH - 1 },
    }
    expect(shoppersNow(shopping, 'me', now).map((s) => s.name)).toEqual(['Sam'])
    expect(shoppersNow(undefined, 'me', now)).toEqual([])
  })
})
