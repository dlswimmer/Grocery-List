/**
 * Kroger public API (King Soopers is a Kroger store): find stores near a ZIP
 * and look up which aisle a product is in at one of them.
 * Docs: https://developer.kroger.com/api-products/api/product-api-public
 *
 * No Node-only code here: the web app imports this file too, because Kroger's
 * firewall refuses requests from Google Cloud, so phones call Kroger directly.
 */

export const KROGER_API = 'https://api.kroger.com/v1'
const API = KROGER_API

export interface KrogerStore {
  locationId: string
  name: string
  address: string
}

export interface AisleResult {
  aisle: string
  product: string
  price: number | null
  /** The app's category for the product Kroger found, when its categories say ('' if not). */
  category?: string
}

/** A refused Kroger request, with its HTTP status. */
export class KrogerError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** "(403: reason from Kroger)" so a failure says why. */
export async function failure(what: string, res: Response): Promise<KrogerError> {
  const text = await res.text().catch(() => '')
  let reason = text.replace(/\s+/g, ' ').slice(0, 200)
  try {
    const j = JSON.parse(text) as { errors?: { reason?: string }; error_description?: string; message?: string }
    reason = j.errors?.reason ?? j.error_description ?? j.message ?? ''
  } catch {
    /* not JSON */
  }
  return new KrogerError(`${what} (${res.status}${reason ? `: ${reason}` : ''})`, res.status)
}

export async function findStores(
  auth: string,
  zip: string,
  fetcher: typeof fetch = fetch,
  headers: Record<string, string> = {},
): Promise<KrogerStore[]> {
  const url = `${API}/locations?filter.zipCode.near=${encodeURIComponent(zip)}&filter.limit=10`
  const res = await fetcher(url, { headers: { Accept: 'application/json', ...headers, Authorization: `Bearer ${auth}` } })
  if (!res.ok) throw await failure('Kroger store search failed', res)
  const body = (await res.json()) as { data?: RawLocation[] }
  return (body.data ?? []).map((l) => ({
    locationId: l.locationId,
    name: l.name,
    address: [l.address?.addressLine1, l.address?.city].filter(Boolean).join(', '),
  }))
}

export async function lookupAisle(
  auth: string,
  locationId: string,
  term: string,
  fetcher: typeof fetch = fetch,
  headers: Record<string, string> = {},
  category = '',
  upc = '',
): Promise<AisleResult | null> {
  // A UPC from a shelf-tag photo finds the exact product; fall back to the name.
  const ids = krogerProductIds(upc)
  if (ids.length) {
    const byId =
      `${API}/products?filter.productId=${ids.join(',')}` + `&filter.locationId=${encodeURIComponent(locationId)}`
    const r = await fetcher(byId, { headers: { Accept: 'application/json', ...headers, Authorization: `Bearer ${auth}` } })
    if (r.ok) {
      const found = pickAisle(((await r.json()) as { data?: RawProduct[] }).data ?? [])
      if (found) return found
    }
  }
  const url =
    `${API}/products?filter.term=${encodeURIComponent(term)}` +
    `&filter.locationId=${encodeURIComponent(locationId)}&filter.limit=10`
  const res = await fetcher(url, { headers: { Accept: 'application/json', ...headers, Authorization: `Bearer ${auth}` } })
  if (!res.ok) throw await failure('Kroger product search failed', res)
  const body = (await res.json()) as { data?: RawProduct[] }
  return pickAisle(body.data ?? [], category, term)
}

/**
 * Kroger product IDs are the UPC without its check digit, padded to 13 digits.
 * A tag may print the UPC with or without the check digit, so try both.
 */
export function krogerProductIds(code: string): string[] {
  const d = code.replace(/\D/g, '')
  if (d.length < 8 || d.length > 14) return []
  const pad = (s: string) => s.padStart(13, '0').slice(-13)
  return [...new Set([pad(d), pad(d.slice(0, -1))])]
}

/**
 * Most search results for a plain word ("milk") sit in the same aisle, so take
 * the aisle most of the top results share, and the first such product's price.
 */
export function pickAisle(all: RawProduct[], category = '', term = ''): AisleResult | null {
  // Prefer products in the item's own category ("Sugar snap peas" in Produce,
  // not the frozen ones), when Kroger has any.
  const words = category.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2)
  const inCategory = words.length
    ? all.filter((p) => p.categories?.some((c) => words.some((w) => c.toLowerCase().includes(w))))
    : []
  const products = inCategory.some((p) => formatAisle(p.aisleLocations?.[0])) ? inCategory : all
  const counts = new Map<string, { n: number; first: RawProduct }>()
  for (const p of products) {
    const aisle = formatAisle(p.aisleLocations?.[0])
    if (!aisle) continue
    const entry = counts.get(aisle)
    if (entry) entry.n++
    else counts.set(aisle, { n: 1, first: p })
  }
  let best: [string, { n: number; first: RawProduct }] | null = null
  for (const e of counts) if (!best || e[1].n > best[1].n) best = e
  if (!best) return null
  const aisle = best[0]
  // The product shown (and whose price is saved) is the closest to what was
  // asked for in that aisle, not just the first: "Potatoes" shouldn't come
  // back as "Sweet Potato".
  const inAisle = products.filter((p) => formatAisle(p.aisleLocations?.[0]) === aisle)
  const chosen = term ? closest(inAisle, term) : best[1].first
  const item = chosen.items?.[0]
  const price = item?.price?.promo || item?.price?.regular || null
  const found = appCategory(chosen.categories)
  return { aisle, product: chosen.description ?? '', price: price || null, ...(found ? { category: found } : {}) }
}

/** Words that make a product another kind of thing than the plain item. */
const VARIETY = new Set(['sweet', 'frozen', 'canned', 'dried', 'instant', 'mashed', 'diet', 'sugar', 'powdered', 'flavored'])
const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter(Boolean)
const singular = (w: string) => w.replace(/(?:es|s)$/, '')

/**
 * The product whose name is the plain item: it has the item's main word, and
 * the word before it isn't a variety the item didn't ask for, and it has the
 * item's other words. Ties keep
 * Kroger's own order.
 */
export function closest(products: RawProduct[], term: string): RawProduct {
  const asked = words(term)
  const head = singular(asked[asked.length - 1] ?? '')
  const score = (p: RawProduct) => {
    const ws = words(p.description ?? '')
    const at = ws.findIndex((w) => singular(w) === head)
    if (at === -1) return 0
    const before = ws[at - 1]
    const plain = before && VARIETY.has(before) && !asked.includes(before) ? 1 : 2
    // "Sweet potatoes" asked: a product that also says "sweet" is closer.
    const hasAll = asked.slice(0, -1).every((w) => ws.includes(w)) ? 1 : 0
    return plain * 2 + hasAll
  }
  let pick = products[0]
  let top = -1
  for (const p of products) {
    const sc = score(p)
    if (sc > top) {
      top = sc
      pick = p
    }
  }
  return pick
}

/**
 * Kroger's product categories ("Candy", "Cleaning Products", …) → the app's
 * own (src/data/categories.ts). Used to fix items typed with a name the app
 * didn't know ("Hershey kisses", "Doritos"), which land in Other. First match
 * wins, so the more specific words come first.
 */
const KROGER_CATEGORIES: [RegExp, string][] = [
  [/frozen/, 'Frozen'],
  [/produce/, 'Produce'],
  [/bakery|bread/, 'Bakery'],
  [/deli/, 'Deli'],
  [/meat|seafood/, 'Meat & Seafood'],
  [/dairy|eggs/, 'Dairy & Eggs'],
  [/breakfast|cereal/, 'Breakfast & Cereal'],
  [/pasta|rice|grain/, 'Pasta, Rice & Grains'],
  [/canned|soup/, 'Canned & Jarred'],
  [/condiment|sauce|dressing|spread/, 'Condiments & Sauces'],
  [/baking|spice/, 'Baking & Spices'],
  [/international/, 'International'],
  [/candy|snack|chips|cookie|cracker/, 'Snacks'],
  [/beverage|drink|juice|coffee|tea|water|beer|wine|spirit/, 'Beverages'],
  [/cleaning|laundry|household|batter|kitchen|home|garden|patio|party|hardware|electronic|seasonal/, 'Household & Cleaning'],
  [/paper|plastic|wrap/, 'Paper & Plastic'],
  [/baby/, 'Baby'],
  [/pet/, 'Pet'],
  [/health|pharmacy|medicine|vitamin/, 'Health & Pharmacy'],
  [/personal|beauty|hair|skin|oral/, 'Personal Care'],
]

export function appCategory(categories: string[] | undefined): string {
  for (const c of categories ?? []) {
    const name = c.toLowerCase()
    if (name.includes('natural') && name.includes('organic')) continue // says nothing about where it sits
    for (const [re, cat] of KROGER_CATEGORIES) if (re.test(name)) return cat
  }
  return ''
}

/**
 * Kroger numbers real aisles 1–99 and departments 100–199 (105 is produce at
 * Flying Horse). Bigger numbers are bins or displays (Granny Smith apples
 * came back as "353"), which don't help anyone find the item.
 */
export const MAX_AISLE = 199
const usable = (n: string) => !/^\d+$/.test(n) || (Number(n) > 0 && Number(n) <= MAX_AISLE)

/** { number: "14" } → "14"; { description: "PRODUCE" } → "Produce". */
export function formatAisle(loc: RawAisle | undefined): string {
  if (!loc) return ''
  const n = (loc.number ?? '').trim()
  if (n && n !== '0' && usable(n)) return n
  const d = (loc.description ?? '').trim()
  if (!d) return ''
  const words = d.toLowerCase().replace(/^aisle\s+/, '')
  if (!usable(words)) return ''
  return /^\d/.test(words) ? words : words.replace(/\b\w/g, (c) => c.toUpperCase())
}

export interface RawAisle {
  number?: string
  description?: string
}
export interface RawProduct {
  description?: string
  categories?: string[]
  aisleLocations?: RawAisle[]
  items?: { price?: { regular?: number; promo?: number } }[]
}
interface RawLocation {
  locationId: string
  name: string
  address?: { addressLine1?: string; city?: string }
}
