import { describe, expect, it } from 'vitest'
import { formatAisle, pickAisle, type RawProduct } from './kroger.js'

describe('formatAisle', () => {
  it('uses the aisle number', () => expect(formatAisle({ number: '14', description: 'AISLE 14' })).toBe('14'))
  it('names departments', () => expect(formatAisle({ number: '0', description: 'PRODUCE' })).toBe('Produce'))
  it('handles nothing', () => expect(formatAisle(undefined)).toBe(''))
})

describe('pickAisle by category', () => {
  it("prefers products in the item's category", () => {
    const frozen = { aisleLocations: [{ number: '40' }], categories: ['Frozen'] }
    const fresh = { aisleLocations: [{ number: '0', description: 'PRODUCE' }], categories: ['Produce'] }
    expect(pickAisle([frozen, frozen, fresh], 'Produce')?.aisle).toBe('Produce')
    expect(pickAisle([frozen, frozen, fresh])?.aisle).toBe('40')
    expect(pickAisle([frozen, frozen], 'Produce')?.aisle).toBe('40')
  })
})

describe('pickAisle', () => {
  const p = (number: string, regular?: number): RawProduct => ({
    description: `thing in ${number}`,
    aisleLocations: [{ number }],
    items: [{ price: { regular } }],
  })
  it('picks the aisle most results share', () => {
    expect(pickAisle([p('3'), p('14', 3.79), p('14'), p('14')])).toEqual({
      aisle: '14',
      product: 'thing in 14',
      price: 3.79,
    })
  })
  it('returns null when nothing has an aisle', () => {
    expect(pickAisle([{ description: 'x' }])).toBeNull()
  })
})

describe('API calls (fake fetch)', async () => {
  const { findStores, lookupAisle, token, resetTokenCache } = await import('./kroger.js')
  const fake = (body: unknown, ok = true) =>
    (async () => ({ ok, status: ok ? 200 : 401, json: async () => body, text: async () => JSON.stringify(body) })) as unknown as typeof fetch

  it('gets and caches a token', async () => {
    resetTokenCache()
    expect(await token('id', 'secret', fake({ access_token: 'abc', expires_in: 1800 }))).toBe('abc')
    expect(await token('id', 'secret', fake({}, false))).toBe('abc')
  })
  it('reports a bad secret', async () => {
    resetTokenCache()
    await expect(token('id', 'bad', fake({}, false))).rejects.toThrow('Kroger sign-in failed (401)')
  })
  it("includes Kroger's reason when a search is refused", async () => {
    const refused = (async () => ({
      ok: false,
      status: 403,
      text: async () => '{"errors":{"reason":"Forbidden scope","code":"Forbidden"}}',
    })) as unknown as typeof fetch
    await expect(findStores('t', '80921', refused)).rejects.toThrow('Kroger store search failed (403: Forbidden scope)')
  })
  it('maps stores', async () => {
    const stores = await findStores('t', '80202', fake({
      data: [{ locationId: '62000123', name: 'King Soopers - Colfax', address: { addressLine1: '1 Main St', city: 'Denver' } }],
    }))
    expect(stores).toEqual([{ locationId: '62000123', name: 'King Soopers - Colfax', address: '1 Main St, Denver' }])
  })
  it('looks up an aisle', async () => {
    const r = await lookupAisle('t', '62000123', 'milk', fake({
      data: [{ description: 'Kroger 2% Milk', aisleLocations: [{ number: '14' }], items: [{ price: { regular: 3.79 } }] }],
    }))
    expect(r).toEqual({ aisle: '14', product: 'Kroger 2% Milk', price: 3.79 })
  })
})
