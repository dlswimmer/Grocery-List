/**
 * Learning the order you walk a store from the order you check things off.
 *
 * Each trip (checks at one store with no gap over TRIP_GAP) records the order
 * in which sections (categories) were first checked off. When a trip ends, each
 * section's position in it (0 = first, 1 = last) is blended into a running
 * score per store; sorting by score gives the learned walking order.
 */

export const TRIP_GAP = 2 * 60 * 60 * 1000 // 2 hours without a check ends a trip
const WEIGHT = 0.35 // how much one trip moves a section's score

export interface Trip {
  last: number
  sections: string[]
  /** Item keys in the order they were first checked off. */
  items?: string[]
}

/** Add a check-off to the current trip, or start a new one. Returns the trip that ended, if any. */
export function recordCheck(
  trip: Trip | null,
  section: string,
  now: number,
  item?: string,
): { trip: Trip; ended: Trip | null } {
  if (!trip || now - trip.last > TRIP_GAP) {
    return { trip: { last: now, sections: [section], items: item ? [item] : [] }, ended: trip }
  }
  const sections = trip.sections.includes(section) ? trip.sections : [...trip.sections, section]
  const had = trip.items ?? []
  const items = !item || had.includes(item) ? had : [...had, item]
  return { trip: { last: now, sections, items }, ended: null }
}

/** Fewer items than this in a trip teach nothing about where single items are. */
export const MIN_ITEMS_TO_LEARN = 4

/**
 * Where each item sits in one trip (0 = first checked, 1 = last), blended into
 * the item's running position at that store. Same scale as section scores.
 */
export function learnItemsFromTrip(
  positions: Record<string, number | undefined>,
  items: string[],
): Record<string, number> {
  if (items.length < MIN_ITEMS_TO_LEARN) return {}
  return learnFromTrip(
    Object.fromEntries(Object.entries(positions).filter(([, v]) => v !== undefined)) as Record<string, number>,
    items,
  )
}

/**
 * Put things in walking order by their own positions. Things with no position
 * yet stay right after whatever they followed in the default order, so the
 * category/aisle order is the fallback.
 * Returns the reordered things with the key each was sorted by.
 */
export function orderByPosition<T>(
  baseline: T[],
  position: (t: T) => number | undefined,
): { item: T; key: number }[] {
  const pos = baseline.map(position)
  const first = pos.findIndex((p) => p !== undefined)
  const n = baseline.length
  let anchor = 0
  let anchorAt = 0
  const keyed = baseline.map((item, i) => {
    const p = pos[i]
    let key: number
    if (p !== undefined) {
      key = p
      anchor = p
      anchorAt = i
    } else if (first === -1) {
      key = n > 1 ? i / (n - 1) : 0 // nothing placed yet: spread the default order out
    } else if (i < first) {
      key = pos[first]! - GAP * (first - i)
    } else {
      key = anchor + GAP * (i - anchorAt)
    }
    return { item, key, i }
  })
  return keyed.sort((a, b) => a.key - b.key || a.i - b.i).map(({ item, key }) => ({ item, key }))
}
/** Space between an unplaced thing and the one it follows. */
const GAP = 1e-3

/**
 * Positions for things moved by hand. `order` is the new order, `keys` the
 * position each had before (same scale), `moved` which ones were moved. Moved
 * things get positions spread between the unmoved things around them.
 */
export function placeMoved<T>(order: T[], keys: Map<T, number>, moved: Set<T>): Map<T, number> {
  const out = new Map<T, number>()
  const STEP = 0.02
  let i = 0
  while (i < order.length) {
    if (!moved.has(order[i])) {
      i++
      continue
    }
    let j = i
    while (j < order.length && moved.has(order[j])) j++
    const before = i > 0 ? keys.get(order[i - 1]) : undefined
    const after = j < order.length ? keys.get(order[j]) : undefined
    const run = j - i
    const lo = before ?? (after !== undefined ? after - STEP * (run + 1) : 0)
    const hi = after ?? lo + STEP * (run + 1)
    for (let k = 0; k < run; k++) out.set(order[i + k], lo + ((hi - lo) * (k + 1)) / (run + 1))
    i = j
  }
  return out
}

/** New scores after a trip. Trips through fewer than 2 sections teach nothing. */
export function learnFromTrip(scores: Record<string, number>, sections: string[]): Record<string, number> {
  if (sections.length < 2) return {}
  const changed: Record<string, number> = {}
  sections.forEach((s, i) => {
    const position = i / (sections.length - 1)
    const old = scores[s]
    changed[s] = old === undefined ? position : old * (1 - WEIGHT) + position * WEIGHT
  })
  return changed
}

/** Sections in learned walking order. */
export function learnedOrder(scores: Record<string, number> | undefined): string[] {
  return Object.entries(scores ?? {})
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .map(([s]) => s)
}

// The trip in progress lives on this device only.
const tripKey = (listId: string, store: string) => `trip:${listId}:${store}`
export function loadTrip(listId: string, store: string): Trip | null {
  try {
    return JSON.parse(localStorage.getItem(tripKey(listId, store)) ?? 'null') as Trip | null
  } catch {
    return null
  }
}
export function saveTrip(listId: string, store: string, trip: Trip | null) {
  try {
    if (trip) localStorage.setItem(tripKey(listId, store), JSON.stringify(trip))
    else localStorage.removeItem(tripKey(listId, store))
  } catch {
    /* private mode: no learning */
  }
}
