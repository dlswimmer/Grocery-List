/** Normalized key for an item name, safe to use as a Firestore document id. */
export function itemKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[/\\.#$[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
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
