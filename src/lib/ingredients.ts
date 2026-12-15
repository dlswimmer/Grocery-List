import { capitalize, itemKey } from './text'
import { guessCategory, type Suggestion } from './suggest'

export interface ParsedLine {
  /** What was pasted, for showing next to the guess. */
  original: string
  quantity: string
  name: string
  /**
   * The name before cooking words were dropped ("Diced tomatoes"), when that
   * differs: some of those words name what to buy, so a known item by this
   * name wins over `name` ("Tomatoes", fresh, in Produce).
   */
  full?: string
}

const FRACTIONS: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅛': '1/8' }

const UNITS = [
  'cups?', 'c\\.?', 'tablespoons?', 'tbsps?\\.?', 'tbs\\.?', 'T', 'teaspoons?', 'tsps?\\.?', 't',
  'ounces?', 'oz\\.?', 'pounds?', 'lbs?\\.?', 'grams?', 'g', 'kilograms?', 'kg', 'milliliters?', 'ml',
  'liters?', 'l', 'quarts?', 'qt', 'pints?', 'pt', 'gallons?', 'gal',
  'cloves?', 'cans?', 'jars?', 'bottles?', 'packages?', 'pkgs?', 'packs?', 'boxes', 'box', 'bags?',
  'bunch(?:es)?', 'heads?', 'slices?', 'sticks?', 'pinch(?:es)?', 'dash(?:es)?', 'sprigs?', 'stalks?',
  'pieces?', 'dozen', 'x',
]
const QTY = '(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?)(?:\\s*(?:-|to)\\s*\\d+(?:\\.\\d+)?)?'
const LEAD = new RegExp(`^(${QTY}(?![\\d.%]))?\\s*(?:(${UNITS.join('|')})\\b\\.?)?\\s*(?:of\\s+)?(.*)$`, 'i')

/** Cooking words that describe preparation, not what to buy. */
const PREP = new Set([
  'fresh', 'freshly', 'chopped', 'diced', 'minced', 'finely', 'thinly', 'roughly', 'coarsely', 'large',
  'small', 'medium', 'ripe', 'softened', 'melted', 'beaten', 'divided', 'packed', 'heaping', 'cold',
  'warm', 'peeled', 'seeded', 'cubed', 'trimmed', 'rinsed', 'drained', 'halved', 'quartered', 'about',
  'extra', 'room-temperature', 'lightly',
])

/** Things a recipe lists that you don't buy. */
const SKIP = new Set(['water', 'ice water', 'hot water', 'warm water', 'cold water'])

/** A single web link (a recipe page), not a list. */
export function isLink(text: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(text.trim())
}

/** Split pasted text into lines: one per line, or comma-separated on a single line. */
export function splitPasted(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (lines.length > 1) return lines
  return (lines[0] ?? '').split(/[,;]/).map((l) => l.trim()).filter(Boolean)
}

/** "2 cups finely chopped onions, divided" → { quantity: "2 cups", name: "Onions" }. */
/**
 * A shopping line, as Claude or a person would write it: only the quantity
 * and unit come off, so brands and qualifiers stay
 * ("Cento crushed San Marzano tomatoes", "1 lb 99% lean ground beef" → 1 lb + "99% lean ground beef").
 */
export function parseShoppingLine(line: string): ParsedLine | null {
  const text = line
    .replace(/^\s*(?:[-*•·▢☐□]|\[\s?\]|\d+[.)])\s+/, '')
    .replace(/[½⅓⅔¼¾⅛]/g, (f) => ` ${FRACTIONS[f]}`)
    .replace(/\s+/g, ' ')
    .trim()
  const m = text.match(LEAD)
  if (!m) return null
  const amount = (m[1] ?? '').trim()
  const unit = m[2] && m[2].toLowerCase() !== 'x' ? m[2] : ''
  const name = (m[3] ?? '').trim()
  if (!name || SKIP.has(name.toLowerCase())) return null
  return { original: line.trim(), quantity: [amount, unit].filter(Boolean).join(' '), name: capitalize(name) }
}

export function parseLine(line: string): ParsedLine | null {
  let text = line
    .replace(/^\s*(?:[-*•·▢☐□]|\[\s?\]|\d+[.)])\s+/, '') // bullets, checkboxes, numbering
    .replace(/[½⅓⅔¼¾⅛]/g, (f) => ` ${FRACTIONS[f]}`)
    .replace(/\([^)]*\)/g, ' ') // "(about 2 lbs)"
    .replace(/\s+/g, ' ')
    .trim()
  text = text.split(/,|\bfor (?:serving|garnish)\b|\bto taste\b|\boptional\b/i)[0].trim()
  const m = text.match(LEAD)
  if (!m) return null
  const amount = (m[1] ?? '').trim()
  const unit = m[2] && m[2].toLowerCase() !== 'x' ? m[2] : ''
  const all = (m[3] ?? '').split(' ').filter(Boolean)
  const words = all.filter((w) => !PREP.has(w.toLowerCase().replace(/[^a-z-]/g, '')))
  const tidy = (ws: string[]) => ws.join(' ').replace(/^(?:and|or)\s+/i, '').trim()
  const name = tidy(words)
  if (!name || SKIP.has(name.toLowerCase())) return null
  const full = tidy(all)
  return {
    original: line.trim(),
    quantity: [amount, unit].filter(Boolean).join(' '),
    name: capitalize(name),
    ...(full !== name ? { full: capitalize(full) } : {}),
  }
}

export interface Matched {
  original: string
  quantity: string
  name: string
  category: string
  aisle: string
  store: string
  price: number | null
  /** True when it matched something the list or catalog already knows. */
  known: boolean
}

/**
 * Map a parsed line onto a known item where possible, so "boneless skinless
 * chicken breasts" becomes the list's "Chicken breasts".
 */
export function matchLine(index: Suggestion[], line: ParsedLine): Matched {
  const key = itemKey(line.name)
  const byKey = new Map(index.map((s) => [itemKey(s.name), s]))
  let hit = (line.full ? byKey.get(itemKey(line.full)) : undefined) ?? byKey.get(key)
  if (!hit) {
    // Longest known name the line ends with ("…chicken breast" → "chicken breast").
    const words = key.split(' ')
    for (let i = 1; i < words.length && !hit; i++) hit = byKey.get(words.slice(i).join(' '))
  }
  if (hit) {
    return { original: line.original, quantity: line.quantity, name: hit.name, category: inACan(line.quantity, hit.category),
      aisle: hit.aisle, store: hit.store, price: hit.price, known: true }
  }
  return { original: line.original, quantity: line.quantity, name: line.name,
    category: inACan(line.quantity, guessCategory(index, line.full ?? line.name)), aisle: '', store: '', price: null, known: false }
}

/** "1 can tomatoes" is canned, whatever fresh tomatoes are filed under. */
function inACan(quantity: string, category: string): string {
  return category === 'Produce' && /\b(?:cans?|jars?)\b/i.test(quantity) ? 'Canned & Jarred' : category
}
