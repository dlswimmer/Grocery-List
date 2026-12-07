import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

export interface RecipeResult {
  name: string
  /** Ingredient lines as the page writes them ("2 cups chopped onions"). */
  ingredients: string[]
  servings: string
}

/** Text that may hold HTML tags and entities → plain text. */
export function plain(s: string): string {
  return s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/\s+/g, ' ')
    .trim()
}

function isRecipe(node: unknown): node is Record<string, unknown> {
  if (!node || typeof node !== 'object') return false
  const t = (node as Record<string, unknown>)['@type']
  return t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'))
}

/** Find a schema.org Recipe anywhere in a JSON-LD value (@graph, arrays, nesting). */
function findRecipe(node: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 6 || !node || typeof node !== 'object') return null
  if (isRecipe(node)) return node
  const kids = Array.isArray(node) ? node : Object.values(node as Record<string, unknown>)
  for (const k of kids) {
    const hit = findRecipe(k, depth + 1)
    if (hit) return hit
  }
  return null
}

const asText = (v: unknown): string =>
  typeof v === 'string' ? plain(v) : Array.isArray(v) ? asText(v[0]) : typeof v === 'number' ? String(v) : ''

/**
 * A recipe's name and ingredient lines from a recipe page's HTML. Almost every
 * recipe site publishes them as schema.org JSON-LD (it's what Google shows);
 * a few use microdata (itemprop="recipeIngredient").
 */
export function parseRecipePage(html: string): RecipeResult | null {
  const scripts = html.matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)
  for (const m of scripts) {
    let data: unknown
    try {
      data = JSON.parse(m[1].trim())
    } catch {
      continue
    }
    const r = findRecipe(data)
    if (!r) continue
    const raw = r.recipeIngredient ?? r.ingredients
    const ingredients = (Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/\n/) : [])
      .map((x) => asText(x))
      .filter(Boolean)
    if (ingredients.length) {
      return { name: asText(r.name), ingredients: ingredients.slice(0, 80), servings: asText(r.recipeYield) }
    }
  }
  const micro = [
    ...html.matchAll(/<([a-z]+)[^>]*itemprop=["'](?:recipeIngredient|ingredients)["'][^>]*>([\s\S]*?)<\/\1>/gi),
  ]
    .map((m) => plain(m[2]))
    .filter(Boolean)
  if (micro.length) {
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    return { name: title ? plain(title[1]).split(/\s[|–-]\s/)[0] : '', ingredients: micro.slice(0, 80), servings: '' }
  }
  return null
}

/** True for loopback, private, link-local (cloud metadata) and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number)
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    )
  }
  const v6 = ip.toLowerCase()
  if (v6.startsWith('::ffff:')) return isPrivateAddress(v6.slice(7))
  return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6)
}

export class RecipeError extends Error {}

/** Only public http(s) pages: no internal hosts, so this can't be used to reach Google's own network. */
async function checkUrl(url: URL) {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new RecipeError("That doesn't look like a web link.")
  if (url.username || url.password || (url.port && url.port !== '80' && url.port !== '443')) {
    throw new RecipeError("That link can't be opened.")
  }
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (!host.includes('.') || /\.(internal|local|localhost)$/i.test(host)) throw new RecipeError("That link can't be opened.")
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => [])
  if (!addrs.length) throw new RecipeError("Couldn't find that website. Check the link.")
  if (addrs.some((a) => isPrivateAddress(a.address))) throw new RecipeError("That link can't be opened.")
}

const MAX_BYTES = 4_000_000

/** Fetch a recipe page (following up to 4 redirects, each checked) and read its ingredients. */
export async function fetchRecipe(link: string, fetcher: typeof fetch = fetch): Promise<RecipeResult> {
  let url: URL
  try {
    url = new URL(link.trim())
  } catch {
    throw new RecipeError("That doesn't look like a web link.")
  }
  for (let hop = 0; hop < 5; hop++) {
    await checkUrl(url)
    const res = await fetcher(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
      headers: {
        // Some recipe sites turn away requests that don't look like a browser.
        'User-Agent': 'Mozilla/5.0 (compatible; GroceryListRecipeReader/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    })
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      url = new URL(res.headers.get('location')!, url)
      continue
    }
    if (!res.ok) {
      throw new RecipeError(
        res.status === 403 || res.status === 429
          ? "That website wouldn't let the app read it. Copy the ingredients and paste them instead."
          : `That page didn't load (error ${res.status}).`,
      )
    }
    const html = await readCapped(res)
    const recipe = parseRecipePage(html)
    if (!recipe) {
      throw new RecipeError("Couldn't find a recipe on that page. Copy the ingredients and paste them instead.")
    }
    return recipe
  }
  throw new RecipeError('That link redirects too many times.')
}

async function readCapped(res: Response): Promise<string> {
  if (!res.body) return res.text()
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    size += value.length
    if (size > MAX_BYTES) {
      await reader.cancel()
      break
    }
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}
