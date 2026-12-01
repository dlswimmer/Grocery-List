import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'

/** Same list as src/data/categories.ts in the app. */
export const CATEGORIES = [
  'Produce',
  'Bakery',
  'Deli',
  'Meat & Seafood',
  'Dairy & Eggs',
  'Breakfast & Cereal',
  'Pasta, Rice & Grains',
  'Canned & Jarred',
  'Condiments & Sauces',
  'Baking & Spices',
  'International',
  'Snacks',
  'Beverages',
  'Frozen',
  'Household & Cleaning',
  'Paper & Plastic',
  'Personal Care',
  'Health & Pharmacy',
  'Baby',
  'Pet',
  'Other',
] as const

export const TagSchema = z.object({
  found: z.boolean().describe('false if the photo shows no grocery product or shelf tag'),
  name: z.string().describe('General shopping-list name without brand, e.g. "Tortilla Chips" or "Cheddar Cheese"'),
  brand: z.string().describe('Brand and variety as printed, e.g. "Tostitos Scoops", or "" if none or store brand is unclear'),
  code: z
    .string()
    .describe('The UPC barcode digits, or the store item number if there is no UPC, digits only; "" if none is readable'),
  price: z.number().nullable().describe('Price for one item in dollars, or null if no price is visible'),
  category: z.enum(CATEGORIES),
})

export type TagResult = z.infer<typeof TagSchema>

export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type MediaType = (typeof MEDIA_TYPES)[number]

const PROMPT = `This photo is of a grocery shelf tag or a product, taken by someone adding it to their shopping list.
Give a general name a person would write on a grocery list, without brand, size or weight (for example "Tortilla Chips"). Put the brand and variety separately (for example "Tostitos Scoops").
For price, use the regular price for one item. If the tag shows a sale price that applies to one item, use the sale price. Ignore unit prices like "per oz". Use null if no price is visible.
If the tag or package shows a UPC (the digits under a barcode, or labeled UPC), give its digits. Otherwise give the store's item number if one is printed (Costco tags show one). Only copy digits you can read clearly; use "" otherwise.
Pick the store section it belongs in.`

/** Read a shelf tag or product photo. Returns null when nothing usable is in it. */
export async function readShelfTag(
  client: Anthropic,
  image: string,
  mediaType: MediaType,
): Promise<Omit<TagResult, 'found'> | null> {
  const response = await client.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 2000,
    output_config: { effort: 'low', format: zodOutputFormat(TagSchema) },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
          { type: 'text', text: PROMPT },
        ],
      },
    ],
  })
  if (response.stop_reason === 'refusal') return null
  const out = response.parsed_output
  if (!out || !out.found || !out.name.trim()) return null
  const price = out.price != null && out.price > 0 && out.price < 10000 ? Math.round(out.price * 100) / 100 : null
  const code = out.code.replace(/\D/g, '').slice(0, 14)
  return {
    name: out.name.trim().slice(0, 80),
    brand: out.brand.trim().slice(0, 80),
    code: code.length >= 4 ? code : '',
    price,
    category: out.category,
  }
}
