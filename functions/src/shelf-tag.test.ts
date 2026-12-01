import { describe, expect, it } from 'vitest'
import type Anthropic from '@anthropic-ai/sdk'
import { readShelfTag } from './shelf-tag.js'

const fake = (stop_reason: string, parsed_output: unknown) =>
  ({ messages: { parse: async () => ({ stop_reason, parsed_output }) } }) as unknown as Anthropic

describe('readShelfTag', () => {
  it('returns a cleaned-up result', async () => {
    const r = await readShelfTag(
      fake('end_turn', { found: true, name: ' Tortilla Chips ', brand: 'Tostitos Scoops', code: '0 28400-07193 0', price: 4.999, category: 'Snacks' }),
      'AAAA',
      'image/jpeg',
    )
    expect(r).toEqual({ name: 'Tortilla Chips', brand: 'Tostitos Scoops', code: '028400071930', price: 5, category: 'Snacks' })
  })

  it('returns null when nothing was found or the request was declined', async () => {
    expect(await readShelfTag(fake('end_turn', { found: false, name: '', brand: '', price: null, category: 'Other' }), 'A', 'image/png')).toBeNull()
    expect(await readShelfTag(fake('refusal', null), 'A', 'image/png')).toBeNull()
  })

  it('drops prices that make no sense', async () => {
    const r = await readShelfTag(fake('end_turn', { found: true, name: 'Milk', brand: '', code: '', price: 0, category: 'Dairy & Eggs' }), 'A', 'image/png')
    expect(r?.price).toBeNull()
  })
})
