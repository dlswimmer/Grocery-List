import { itemKey } from './text'

const DAY = 24 * 60 * 60 * 1000

/** Typical days something keeps after it's bought, by name. First match wins. */
const BY_NAME: [RegExp, number][] = [
  [/\b(frozen|canned|can|dried|jar|box|bag of rice|pasta|cereal|flour|sugar|spice|oil|vinegar)\b/, 0],
  [/\b(berr(y|ies)|strawberr|raspberr|blackberr|blueberr)/, 5],
  [/\b(lettuce|spinach|salad|greens|arugula|cilantro|parsley|basil|herb)/, 5],
  [/\b(banana|avocado|mushroom|tomato)/, 5],
  [/\b(apple|orange|lemon|lime|carrot|potato|onion|garlic|cabbage|squash)/, 21],
  [/\b(ground|chicken|turkey|fish|salmon|shrimp|tilapia|cod|steak|pork|beef)/, 2],
  [/\b(bacon|hot dog|sausage|lunch meat|deli|ham)\b/, 7],
  [/\b(milk|cream|half and half)\b/, 7],
  [/\begg/, 28],
  [/\b(yogurt|sour cream|cottage cheese|cream cheese)/, 14],
  [/\b(cheese|butter)\b/, 30],
  [/\b(bread|bagel|tortilla|bun|roll|muffin)/, 6],
]

/** Typical days by store section, for anything the names above don't cover. */
const BY_CATEGORY: Record<string, number> = {
  Produce: 7,
  Bakery: 5,
  Deli: 5,
  'Meat & Seafood': 2,
  'Dairy & Eggs': 10,
}

/**
 * About how many days something keeps once it's home, or 0 when it keeps for
 * a long time (canned, frozen, paper towels) and isn't worth a date.
 */
export function shelfLife(name: string, category: string): number {
  const n = name.toLowerCase()
  for (const [re, days] of BY_NAME) if (re.test(n)) return days
  return BY_CATEGORY[category] ?? 0
}

/** A new pantry row for something, with its use-by date guessed from what it is. */
export function pantryRow(name: string, category: string, quantity = '') {
  return { name, category, quantity, expires: dayFromNow(shelfLife(name, category)) }
}

/** Date as YYYY-MM-DD in this phone's time zone. */
export function isoDay(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** YYYY-MM-DD for `days` from `now` ("" for 0 = no date). */
export function dayFromNow(days: number, now = Date.now()): string {
  if (!days) return ''
  const d = new Date(now)
  d.setDate(d.getDate() + days)
  return isoDay(d.getTime())
}

/** Days until a use-by date: 0 = today, negative = past it, null = no date. */
export function daysLeft(expires: string, now = Date.now()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(expires)
  if (!m) return null
  const t = new Date(now)
  const today = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()
  const end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime()
  return Math.round((end - today) / DAY)
}

export function expiryText(expires: string, now = Date.now()): string {
  const d = daysLeft(expires, now)
  if (d === null) return ''
  if (d < -1) return `Expired ${-d} days ago`
  if (d === -1) return 'Expired yesterday'
  if (d === 0) return 'Use today'
  if (d === 1) return 'Use by tomorrow'
  if (d < 14) return `Use within ${d} days`
  const [, mo, da] = expires.split('-').map(Number)
  return `Good until ${new Date(2000, mo - 1, da).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
}

/** How close to going bad: for the color of the date. */
export function urgency(expires: string, now = Date.now()): 'gone' | 'soon' | 'ok' | 'none' {
  const d = daysLeft(expires, now)
  if (d === null) return 'none'
  if (d < 0) return 'gone'
  if (d <= SOON_DAYS) return 'soon'
  return 'ok'
}

/** "Use soon" means going bad within this many days. */
export const SOON_DAYS = 2

interface Stocked {
  name: string
  expires: string
}

/**
 * Keys of things at home and still good, so suggestions ("Running low?",
 * Usuals) skip them. Expired things don't count: they need buying again.
 */
export function stockedKeys(pantry: Stocked[], now = Date.now()): Set<string> {
  const keys = new Set<string>()
  for (const p of pantry) {
    const d = daysLeft(p.expires, now)
    if (d === null || d >= 0) keys.add(itemKey(p.name))
  }
  return keys
}

/** Things to use up (or toss) first: past their date or within SOON_DAYS, soonest first. */
export function toUseSoon<T extends Stocked>(pantry: T[], now = Date.now()): T[] {
  return pantry
    .map((p) => ({ p, d: daysLeft(p.expires, now) }))
    .filter((x): x is { p: T; d: number } => x.d !== null && x.d <= SOON_DAYS)
    .sort((a, b) => a.d - b.d)
    .map((x) => x.p)
}

/** Pantry order: soonest date first, then things with no date by name. */
export function byExpiry<T extends Stocked>(pantry: T[], now = Date.now()): T[] {
  return [...pantry].sort((a, b) => {
    const da = daysLeft(a.expires, now)
    const db = daysLeft(b.expires, now)
    if (da !== null && db !== null && da !== db) return da - db
    if (da === null && db !== null) return 1
    if (db === null && da !== null) return -1
    return a.name.localeCompare(b.name)
  })
}

/**
 * Things checked off in the last couple of days that aren't in the pantry
 * yet (or were put away before this purchase), to put away in a tap.
 * Ones that go bad come first, since those are the ones worth tracking.
 */
export function justBought<T extends { name: string; category: string; boughtAt?: number[] }>(
  learned: T[],
  pantry: { name: string; addedAt: number }[],
  skipped: Record<string, number>,
  now = Date.now(),
  withinDays = 3,
): T[] {
  const putAway = new Map<string, number>()
  for (const p of pantry) putAway.set(itemKey(p.name), Math.max(putAway.get(itemKey(p.name)) ?? 0, p.addedAt))
  return learned
    .map((l) => ({ l, last: Math.max(0, ...(l.boughtAt ?? [])), key: itemKey(l.name) }))
    .filter(({ last, key }) => last > now - withinDays * DAY && last > (putAway.get(key) ?? 0) && last > (skipped[key] ?? 0))
    .sort(
      (a, b) =>
        Number(shelfLife(b.l.name, b.l.category) > 0) - Number(shelfLife(a.l.name, a.l.category) > 0) || b.last - a.last,
    )
    .map(({ l }) => l)
}
