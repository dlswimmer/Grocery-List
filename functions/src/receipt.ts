import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'
import { CATEGORIES, type MediaType } from './shelf-tag.js'

export const ReceiptSchema = z.object({
  isReceipt: z.boolean().describe('false if the photos show no store receipt'),
  store: z.string().describe('Store name as printed at the top, e.g. "King Soopers", or "" if unclear'),
  date: z.string().describe('Purchase date as YYYY-MM-DD, or "" if not readable'),
  total: z.number().nullable().describe('The final amount paid, including tax, or null if not readable'),
  lines: z.array(
    z.object({
      text: z.string().describe('The line as printed, e.g. "GV WHL MLK 1G"'),
      name: z
        .string()
        .describe(
          'If this is the same product as one of the names on their list, that name exactly as given. Otherwise a general shopping-list name without brand or size, e.g. "Whole Milk"',
        ),
      onList: z.boolean().describe('true if name is copied from their list'),
      quantity: z.number().describe('How many were bought (1 for an item sold by weight)'),
      price: z.number().describe('What was paid for this line in dollars, after any discount for it'),
      category: z.enum(CATEGORIES),
    }),
  ),
})

export interface ReceiptLine {
  text: string
  name: string
  onList: boolean
  quantity: number
  /** Dollars paid for the whole line. */
  price: number
  category: string
}

export interface ReceiptResult {
  store: string
  /** YYYY-MM-DD, or "" */
  date: string
  total: number | null
  lines: ReceiptLine[]
}

const PROMPT = (names: string[], stores: string[]) => `These photos are of one grocery store receipt (several photos are parts of the same long receipt, in order; skip lines that appear twice where the photos overlap).

List every product bought. Skip lines that aren't products: subtotals, tax, totals, payment, change, bag fees, bottle deposits, rewards and points.
If a discount, coupon or instant savings line belongs to a product (it usually follows it, e.g. Costco's "/1234567 2.00-"), subtract it from that product's price instead of listing it.
For quantity and price: "2 @ 1.99" is quantity 2, price 3.98. Items sold by weight are quantity 1 with the price paid.
Receipts use shorthand (for example "GV WHL MLK 1G" is Great Value whole milk, "KS" is Kirkland Signature, "KRO" is Kroger brand). Work out what each product is.

Names on their shopping list, for matching:
${names.length ? names.map((n) => `- ${n}`).join('\n') : '(none)'}

When a receipt line is the same kind of product as one of those names, use that name exactly and set onList true. Otherwise give a short general name like they'd write on a grocery list, and set onList false.
${stores.length ? `They shop at: ${stores.join(', ')}. For store, use one of these if it matches.` : ''}`

const money = (n: number | null | undefined) =>
  typeof n === 'number' && Number.isFinite(n) && n > -10000 && n < 100000 ? Math.round(n * 100) / 100 : null

/** Read a receipt (one or more photos). Returns null when it isn't a receipt. */
export async function readReceiptPhotos(
  client: Anthropic,
  images: { data: string; mediaType: MediaType }[],
  names: string[],
  stores: string[],
): Promise<ReceiptResult | null> {
  const response = await client.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    output_config: { effort: 'low', format: zodOutputFormat(ReceiptSchema) },
    messages: [
      {
        role: 'user',
        content: [
          ...images.map((i) => ({
            type: 'image' as const,
            source: { type: 'base64' as const, media_type: i.mediaType, data: i.data },
          })),
          { type: 'text', text: PROMPT(names, stores) },
        ],
      },
    ],
  })
  if (response.stop_reason === 'refusal') return null
  const out = response.parsed_output
  if (!out || !out.isReceipt) return null
  const listed = new Map(names.map((n) => [n.toLowerCase(), n]))
  const lines: ReceiptLine[] = []
  for (const l of out.lines.slice(0, 200)) {
    const price = money(l.price)
    const name = l.name.trim().slice(0, 80)
    if (price == null || price <= 0 || !name) continue
    // Only trust a match to a name we actually sent.
    const match = l.onList ? listed.get(name.toLowerCase()) : undefined
    lines.push({
      text: l.text.trim().slice(0, 80),
      name: match ?? name,
      onList: Boolean(match),
      quantity: l.quantity > 0 && l.quantity < 1000 ? Math.round(l.quantity * 1000) / 1000 : 1,
      price,
      category: l.category,
    })
  }
  if (!lines.length) return null
  const total = money(out.total)
  return {
    store: out.store.trim().slice(0, 60),
    date: /^\d{4}-\d{2}-\d{2}$/.test(out.date) ? out.date : '',
    total: total != null && total > 0 ? total : null,
    lines,
  }
}
