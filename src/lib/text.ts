/**
 * Normalized key for an item name, safe to use as a Firestore document id.
 * Case, accents, extra spaces and plurals are ignored, so "Avocados",
 * "avocado" and " AVOCADO " are the same item.
 */
export function itemKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[/\\.#$[\]]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(singular)
    .join(' ')
}

/** Rough English singular. Only needs to be consistent, since it's used for matching. */
export function singular(word: string): string {
  if (word.length <= 3 || /(ss|us|is)$/.test(word)) return word
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`
  if (/(sses|xes|ches|shes|oes)$/.test(word)) return word.slice(0, -2)
  if (word.endsWith('s')) return word.slice(0, -1)
  return word
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

/**
 * Split a typed entry into quantity and name:
 * "2 milk" → { quantity: "2", name: "milk" }, "3x eggs" → "3", "1.5 lb ground beef" → "1.5 lb".
 */
export function parseEntry(input: string): { quantity: string; name: string } {
  const text = input.trim().replace(/\s+/g, ' ')
  const m = text.match(
    /^(\d+(?:[.,/]\d+)?)\s*(x|lbs?|oz|kg|g|gal|dozen|doz|pk|packs?|bags?|boxes|box|cans?|bottles?|jars?)?\s+(.+)$/i,
  )
  if (!m) return { quantity: '', name: capitalize(text) }
  const unit = m[2] && m[2].toLowerCase() !== 'x' ? ` ${m[2]}` : ''
  return { quantity: `${m[1]}${unit}`, name: capitalize(m[3]) }
}

export function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s
}

/** Key for remembering aisles per store. Firestore map keys can't be empty. */
export function storeKey(store: string): string {
  return store.trim().toLowerCase() || '_any'
}

/**
 * An aisle worth showing. Kroger sometimes gives a bin or display number
 * ("353" for apples) instead of an aisle (1–99) or department (100–199).
 */
export function usableAisle(aisle: string | undefined): string {
  const a = (aisle ?? '').trim()
  return /^\d+$/.test(a) && (Number(a) < 1 || Number(a) > 199) ? '' : a
}
