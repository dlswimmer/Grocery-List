import { capitalize, itemKey } from './text'

/**
 * Turn something said like "milk, eggs and bread" or "two gallons of milk and
 * a dozen eggs" into separate items.
 *
 * Speech recognition often leaves out commas ("milk eggs and bread"), so
 * besides splitting on "and" and commas, runs of words are split into names
 * the list already knows, preferring the fewest pieces. Known names that
 * contain "and" ("Half and half", "Mac and cheese") stay whole.
 */
export interface Spoken {
  quantity: string
  name: string
}

const NUMBERS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8',
  nine: '9', ten: '10', eleven: '11', twelve: '12', couple: '2', few: '3',
}
const UNITS = /^(gallons?|dozen|pounds?|lbs?|bags?|box(es)?|cans?|bottles?|packs?|packages?|jars?|loaf|loaves|bunch(es)?|cartons?|heads?|ounces?|oz|liters?|quarts?|pints?)$/
const UNIT_SHORT: Record<string, string> = { pound: 'lb', pounds: 'lb', lbs: 'lb', ounce: 'oz', ounces: 'oz', gallons: 'gal', gallon: 'gal' }
/** Words between items that aren't part of one: "and", "a", "some", "I need"… */
const FILLER = new Set(['and', 'a', 'an', 'some', 'the', 'add', 'get', 'need', 'we', 'i', 'also', 'plus', 'then', 'please', 'more', 'of', 'buy', 'pick', 'up'])
const SPLIT = /[,.;!?]|\b(?:then|plus|also)\b/i
const MAX_NAME_WORDS = 6
/**
 * Unknown words cost more than a known name, so known names win when they
 * cover everything, but a new two-word name isn't split around one known word.
 */
const unknownCost = (words: number) => 2.5 + 0.9 * (words - 1)

/** Find the quantity words in a piece: "two gallons of" → "2 gal". */
function takeQuantity(words: string[], i: number): { quantity: string; next: number } | null {
  let j = i
  let n = ''
  if (/^\d+([./]\d+)?$/.test(words[j] ?? '')) n = words[j++]
  else if (NUMBERS[words[j]]) n = NUMBERS[words[j++]]
  else if ((words[j] === 'a' || words[j] === 'an') && UNITS.test(words[j + 1] ?? '')) {
    n = '1'
    j++
  }
  let unit = ''
  if (UNITS.test(words[j] ?? '')) unit = words[j++]
  if (!n && !unit) return null
  if (!n && unit !== 'dozen') return null
  if (words[j] === 'of') j++
  if (j >= words.length) return null // "two" alone isn't a quantity of anything
  const u = unit === 'dozen' ? 'dozen' : (UNIT_SHORT[unit] ?? unit.replace(/s$/, ''))
  const quantity = unit === 'dozen' && n ? `${Number(n) * 12 || n}` : [n || '1', u].filter(Boolean).join(' ')
  return { quantity: unit === 'dozen' && !n ? '12' : quantity, next: j }
}

/**
 * Split one comma-free piece into names: the fewest known names, with unknown
 * runs of words kept together, and filler words dropped.
 */
function segment(words: string[], known: Map<string, string>): string[] {
  const n = words.length
  const best: { cost: number; from: number; name: string | null }[] = Array.from({ length: n + 1 }, () => ({
    cost: Infinity,
    from: -1,
    name: null,
  }))
  best[0].cost = 0
  for (let i = 0; i < n; i++) {
    if (best[i].cost === Infinity) continue
    const at = best[i].cost
    const relax = (j: number, cost: number, name: string | null) => {
      if (at + cost < best[j].cost) best[j] = { cost: at + cost, from: i, name }
    }
    if (FILLER.has(words[i])) relax(i + 1, 0, null)
    for (let j = i + 1; j <= Math.min(n, i + MAX_NAME_WORDS); j++) {
      const hit = known.get(itemKey(words.slice(i, j).join(' ')))
      if (hit) relax(j, 1, hit)
    }
    // An unknown run: words up to the next filler word.
    for (let j = i + 1; j <= n && !FILLER.has(words[j - 1]); j++) relax(j, unknownCost(j - i), null)
  }
  const out: string[] = []
  for (let j = n; j > 0; j = best[j].from) {
    const { from, name } = best[j]
    if (name) out.unshift(name)
    else if (!(j - from === 1 && FILLER.has(words[from]))) out.unshift(capitalize(words.slice(from, j).join(' ')))
  }
  return out
}

export function parseSpoken(text: string, knownNames: string[]): Spoken[] {
  const known = new Map(knownNames.map((n) => [itemKey(n), n]))
  const out: Spoken[] = []
  for (const piece of text.toLowerCase().split(SPLIT)) {
    const words = piece.replace(/[^\p{L}\p{N}'/.\s-]/gu, ' ').split(/\s+/).filter(Boolean)
    // Pull out quantities; each belongs to the name that follows it.
    const runs: { quantity: string; words: string[] }[] = [{ quantity: '', words: [] }]
    for (let i = 0; i < words.length; ) {
      const q = takeQuantity(words, i)
      if (q) {
        runs.push({ quantity: q.quantity, words: [] })
        i = q.next
      } else runs[runs.length - 1].words.push(words[i++])
    }
    for (const run of runs) {
      segment(run.words, known).forEach((name, k) => out.push({ quantity: k === 0 ? run.quantity : '', name }))
    }
  }
  // Same thing said twice: keep the first.
  const seen = new Set<string>()
  return out.filter((s) => s.name && !seen.has(itemKey(s.name)) && seen.add(itemKey(s.name)))
}
