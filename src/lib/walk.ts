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
}

/** Add a check-off to the current trip, or start a new one. Returns the trip that ended, if any. */
export function recordCheck(trip: Trip | null, section: string, now: number): { trip: Trip; ended: Trip | null } {
  if (!trip || now - trip.last > TRIP_GAP) {
    return { trip: { last: now, sections: [section] }, ended: trip }
  }
  const sections = trip.sections.includes(section) ? trip.sections : [...trip.sections, section]
  return { trip: { last: now, sections }, ended: null }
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
