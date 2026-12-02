import { describe, expect, it } from 'vitest'
import type Anthropic from '@anthropic-ai/sdk'
import { readReceiptPhotos } from './receipt.js'

const fake = (stop_reason: string, parsed_output: unknown) =>
  ({ messages: { parse: async () => ({ stop_reason, parsed_output }) } }) as unknown as Anthropic

const IMG = [{ data: 'AAAA', mediaType: 'image/jpeg' as const }]
const line = (over: object) => ({ text: 'X', name: 'X', onList: false, quantity: 1, price: 1, category: 'Other', ...over })

describe('readReceiptPhotos', () => {
  it('keeps matches only to names that were sent, and cleans numbers', async () => {
    const r = await readReceiptPhotos(
      fake('end_turn', {
        isReceipt: true,
        store: ' Walmart ',
        date: '2026-12-01',
        total: 23.456,
        lines: [
          line({ text: 'GV WHL MLK 1G', name: 'milk', onList: true, price: 3.48, category: 'Dairy & Eggs' }),
          line({ text: 'BANANAS', name: 'Bananas', onList: true, price: 1.32 }),
          line({ text: 'TAX', name: 'Tax', price: 0 }),
          line({ text: 'YOGURT 2 @ 1.00', name: 'Yogurt', quantity: 2, price: 2.004 }),
        ],
      }),
      IMG,
      ['Milk'],
      ['Walmart'],
    )
    expect(r).toEqual({
      store: 'Walmart',
      date: '2026-12-01',
      total: 23.46,
      lines: [
        { text: 'GV WHL MLK 1G', name: 'Milk', onList: true, quantity: 1, price: 3.48, category: 'Dairy & Eggs' },
        { text: 'BANANAS', name: 'Bananas', onList: false, quantity: 1, price: 1.32, category: 'Other' },
        { text: 'YOGURT 2 @ 1.00', name: 'Yogurt', onList: false, quantity: 2, price: 2, category: 'Other' },
      ],
    })
  })

  it('returns null for non-receipts and refusals', async () => {
    expect(await readReceiptPhotos(fake('end_turn', { isReceipt: false, store: '', date: '', total: null, lines: [] }), IMG, [], [])).toBeNull()
    expect(await readReceiptPhotos(fake('refusal', null), IMG, [], [])).toBeNull()
  })

  it('drops a bad date', async () => {
    const r = await readReceiptPhotos(
      fake('end_turn', { isReceipt: true, store: '', date: '12/01/26', total: null, lines: [line({})] }),
      IMG,
      [],
      [],
    )
    expect(r?.date).toBe('')
  })
})
