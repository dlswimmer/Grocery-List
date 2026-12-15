import { describe, expect, it } from 'vitest'
import { appCategory, closest, formatAisle, krogerProductIds, pickAisle, type RawProduct } from './kroger.js'

describe('appCategory', () => {
  it('maps Kroger categories onto the app', () => {
    expect(appCategory(['Candy'])).toBe('Snacks')
    expect(appCategory(['Natural & Organic', 'Frozen'])).toBe('Frozen')
    expect(appCategory(['Cleaning Products'])).toBe('Household & Cleaning')
    expect(appCategory(['Something Else'])).toBe('')
    expect(appCategory(undefined)).toBe('')
  })
  it('comes back with the aisle', () => {
    expect(pickAisle([{ description: 'Doritos', categories: ['Snacks'], aisleLocations: [{ number: '25' }] }]))
      .toMatchObject({ aisle: '25', category: 'Snacks' })
  })
})

describe('closest product', () => {
  const produce = (description: string) => ({ description, aisleLocations: [{ number: '105' }] })
  it("doesn't call potatoes sweet potatoes", () => {
    const r = pickAisle([produce('Sweet Potato'), produce('Russet Potatoes 5 lb Bag')], 'Produce', 'Potatoes')
    expect(r?.product).toBe('Russet Potatoes 5 lb Bag')
  })
  it('keeps the variety when it was asked for', () => {
    const r = pickAisle([produce('Russet Potatoes'), produce('Sweet Potato')], 'Produce', 'Sweet potatoes')
    expect(r?.product).toBe('Sweet Potato')
    expect(closest([produce('Milk Chocolate Bar')], 'Bread').description).toBe('Milk Chocolate Bar') // nothing closer
  })
})

describe('formatAisle', () => {
  it('uses the aisle number', () => expect(formatAisle({ number: '14', description: 'AISLE 14' })).toBe('14'))
  it('skips bin numbers', () => {
    expect(formatAisle({ number: '353', description: 'PRODUCE' })).toBe('Produce')
    expect(formatAisle({ number: '353' })).toBe('')
    expect(formatAisle({ number: '105' })).toBe('105')
  })
  it('names departments', () => expect(formatAisle({ number: '0', description: 'PRODUCE' })).toBe('Produce'))
  it('handles nothing', () => expect(formatAisle(undefined)).toBe(''))
})

describe('krogerProductIds', () => {
  it('tries the UPC with and without its check digit, padded to 13', () => {
    expect(krogerProductIds('0 11110 41700 5')).toEqual(['0011110417005', '0001111041700'])
    expect(krogerProductIds('')).toEqual([])
    expect(krogerProductIds('12345')).toEqual([])
  })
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
  it('looks up by UPC first, then falls back to the name', async () => {
    const urls: string[] = []
    const route = (async (url: string) => {
      urls.push(url)
      const body = url.includes('productId')
        ? { data: [{ description: 'Tostitos Scoops', aisleLocations: [{ number: '25' }] }] }
        : { data: [] }
      return { ok: true, status: 200, json: async () => body, text: async () => '' }
    }) as unknown as typeof fetch
    const r = await lookupAisle('t', '62000123', 'Tortilla Chips', route, {}, 'Snacks', '028400071930')
    expect(r?.aisle).toBe('25')
    expect(urls[0]).toContain('filter.productId=0028400071930,0002840007193')
    const none = (async (url: string) => {
      urls.push(url)
      return { ok: true, status: 200, json: async () => ({ data: url.includes('productId') ? [] : [{ aisleLocations: [{ number: '7' }] }] }) }
    }) as unknown as typeof fetch
    expect((await lookupAisle('t', '1', 'chips', none, {}, '', '028400071930'))?.aisle).toBe('7')
  })
})
