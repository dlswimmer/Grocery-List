/**
 * Kroger public API (King Soopers is a Kroger store): find stores near a ZIP
 * and look up which aisle a product is in at one of them.
 * Docs: https://developer.kroger.com/api-products/api/product-api-public
 */

const API = 'https://api.kroger.com/v1'

/**
 * Kroger's firewall (Akamai) answers "Access Denied" to requests that look like
 * bots, including Node's default "node" User-Agent, so identify the app.
 */
const BASE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; GroceryList/1.0; +https://dlswimmer.web.app)',
  Accept: 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
}

export interface KrogerStore {
  locationId: string
  name: string
  address: string
}

export interface AisleResult {
  aisle: string
  product: string
  price: number | null
}

interface Token {
  value: string
  expires: number
}
let cached: Token | null = null

/** App-only OAuth token (client credentials), cached until shortly before it expires. */
export async function token(clientId: string, secret: string, fetcher = fetch): Promise<string> {
  if (cached && cached.expires > Date.now() + 60_000) return cached.value
  const res = await fetcher(`${API}/connect/oauth2/token`, {
    method: 'POST',
    headers: {
      ...BASE_HEADERS,
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}`,
    },
    body: 'grant_type=client_credentials&scope=product.compact',
  })
  if (!res.ok) throw await failure('Kroger sign-in failed', res)
  const body = (await res.json()) as { access_token: string; expires_in: number }
  cached = { value: body.access_token, expires: Date.now() + body.expires_in * 1000 }
  return cached.value
}

export function resetTokenCache() {
  cached = null
}

/** A refused Kroger request, with its HTTP status. */
export class KrogerError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/** "(403: reason from Kroger)" so a failure says why. */
async function failure(what: string, res: Response): Promise<KrogerError> {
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

export async function findStores(auth: string, zip: string, fetcher = fetch): Promise<KrogerStore[]> {
  const url = `${API}/locations?filter.zipCode.near=${encodeURIComponent(zip)}&filter.limit=10`
  const res = await fetcher(url, { headers: { ...BASE_HEADERS, Authorization: `Bearer ${auth}` } })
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
  fetcher = fetch,
): Promise<AisleResult | null> {
  const url =
    `${API}/products?filter.term=${encodeURIComponent(term)}` +
    `&filter.locationId=${encodeURIComponent(locationId)}&filter.limit=10`
  const res = await fetcher(url, { headers: { ...BASE_HEADERS, Authorization: `Bearer ${auth}` } })
  if (!res.ok) throw await failure('Kroger product search failed', res)
  const body = (await res.json()) as { data?: RawProduct[] }
  return pickAisle(body.data ?? [])
}

/**
 * Most search results for a plain word ("milk") sit in the same aisle, so take
 * the aisle most of the top results share, and the first such product's price.
 */
export function pickAisle(products: RawProduct[]): AisleResult | null {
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
  const item = best[1].first.items?.[0]
  const price = item?.price?.promo || item?.price?.regular || null
  return { aisle: best[0], product: best[1].first.description ?? '', price: price || null }
}

/** { number: "14" } → "14"; { description: "PRODUCE" } → "Produce". */
export function formatAisle(loc: RawAisle | undefined): string {
  if (!loc) return ''
  const n = (loc.number ?? '').trim()
  if (n && n !== '0') return n
  const d = (loc.description ?? '').trim()
  if (!d) return ''
  const words = d.toLowerCase().replace(/^aisle\s+/, '')
  return /^\d/.test(words) ? words : words.replace(/\b\w/g, (c) => c.toUpperCase())
}

export interface RawAisle {
  number?: string
  description?: string
}
export interface RawProduct {
  description?: string
  aisleLocations?: RawAisle[]
  items?: { price?: { regular?: number; promo?: number } }[]
}
interface RawLocation {
  locationId: string
  name: string
  address?: { addressLine1?: string; city?: string }
}
