import { itemKey } from './text'

/**
 * Which name a shelf-tag photo should use. Every item on the list (and in the
 * list's history) is scored by how many of the tag's words it shares, and the
 * closest one wins, so the specific name is tried before the general one:
 *   - "Granny Smith Apples" beats "Apples" for a Granny Smith tag;
 *   - a plain "Apples" tag still finds "Granny Smith Apples" on the list;
 *   - a Honeycrisp tag never lands on "Granny Smith Apples" (a different kind).
 * Items on the list now come first, then ones in the cart, then history.
 * When two items tie for closest, it doesn't guess and uses the tag's own name.
 */
export function photoName(
  tag: { name: string; brand: string },
  listNames: { name: string; checked: boolean }[],
  knownNames: string[],
): string {
  const general = itemKey(tag.name).split(' ').filter(Boolean)
  const brandWords = new Set(itemKey(tag.brand).split(' ').filter(Boolean))

  /** How closely `name` matches the tag, or null if it's a different thing. */
  const score = (name: string, fromHistory: boolean) => {
    const words = itemKey(name).split(' ').filter(Boolean)
    // Must be the same kind of thing: it ends with the tag's general name.
    if (words.length < general.length || words.slice(-general.length).join(' ') !== general.join(' ')) return null
    const extra = words.slice(0, -general.length)
    const shared = extra.filter((w) => brandWords.has(w)).length
    const unknown = extra.length - shared
    // Extra words the tag doesn't mention mean another variety. Allow that
    // only for a plain tag (no variety) matching something on the list.
    if (unknown && (brandWords.size || fromHistory)) return null
    return general.length + shared * 2 - unknown
  }

  const tiers = [
    listNames.filter((i) => !i.checked).map((i) => i.name),
    listNames.filter((i) => i.checked).map((i) => i.name),
    knownNames,
  ]
  for (const [t, names] of tiers.entries()) {
    const scored = names
      .map((n) => ({ n, s: score(n, t === 2) }))
      .filter((x): x is { n: string; s: number } => x.s !== null)
    if (!scored.length) continue
    const best = Math.max(...scored.map((x) => x.s))
    const top = scored.filter((x) => x.s === best)
    if (top.length === 1) return top[0].n
    // Same name twice (e.g. once on the list and once in history) isn't a tie.
    if (new Set(top.map((x) => itemKey(x.n))).size === 1) return top[0].n
    return tag.name
  }
  return tag.name
}

/** The brand/variety left over once it's in the name ("Granny Smith" on "Granny Smith Apples" → ""). */
export function noteFor(brand: string, name: string): string {
  const inName = new Set(itemKey(name).split(' '))
  return brand
    .split(/\s+/)
    .filter((w) => w && !inName.has(itemKey(w)))
    .join(' ')
}

const FILLER = new Set(['and', 'with', 'the', 'of', 'no', 'low', 'free', 'fresh', 'organic', 'plain', 'whole', 'mini', 'large', 'small'])

/**
 * Does a tag scanned from an item's own sheet look like that item? Lenient on
 * purpose: any real word of the item's name in the tag's name or brand counts
 * ("Pepperoni" fits a "Pepperoni Crackers" tag, "Goldfish" fits a Goldfish
 * brand), so it only catches clear swaps like a Penne tag on "Rotini".
 */
export function tagFitsItem(tag: { name: string; brand: string; code?: string }, item: { name: string; barcode?: string | null }): boolean {
  if (tag.code && item.barcode && tag.code === item.barcode) return true
  const tagWords = new Set(itemKey(`${tag.name} ${tag.brand}`.replace(/[^\p{L}\p{N}\s]/gu, ' ')).split(' '))
  const itemWords = itemKey(item.name.replace(/[^\p{L}\p{N}\s]/gu, ' '))
    .split(' ')
    .filter((w) => w.length > 2 && !FILLER.has(w))
  if (!tag.name.trim() || !itemWords.length) return true
  return itemWords.some((w) => tagWords.has(w))
}
