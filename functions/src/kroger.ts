/**
 * Server side of the Kroger API: the app sign-in (client credentials), which
 * needs the client secret. Searches live in kroger-api.ts.
 */
import { KROGER_API as API, failure } from './kroger-api.js'

export * from './kroger-api.js'

/**
 * Kroger's firewall (Akamai) answers "Access Denied" to requests that look like
 * bots, including Node's default "node" User-Agent, so identify the app.
 */
export const BASE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; GroceryList/1.0; +https://groceries.dlswimmer.com)',
  Accept: 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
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

/** When the cached token expires (ms since epoch), or 0. */
export function tokenExpiry() {
  return cached?.expires ?? 0
}
