const DAY = 24 * 60 * 60 * 1000

export interface Rhythm {
  /** Days since it was last bought. */
  lastDays: number
  /** Typical days between purchases, once there's enough history. */
  everyDays: number | null
  /** Bought on a rhythm and about due again. */
  due: boolean
  /** How many trips it was bought on. */
  times: number
}

/**
 * How often something gets bought, from the times it was checked off.
 * Purchases less than half a day apart count once.
 */
export function rhythm(boughtAt: number[] | undefined, now = Date.now()): Rhythm | null {
  if (!boughtAt?.length) return null
  const times = [...boughtAt].sort((a, b) => a - b)
  const trips = times.filter((t, i) => i === 0 || t - times[i - 1] > DAY / 2)
  const last = trips[trips.length - 1]
  const lastDays = Math.floor((now - last) / DAY)
  if (trips.length < 3) return { lastDays, everyDays: null, due: false, times: trips.length }
  const gaps = trips.slice(1).map((t, i) => (t - trips[i]) / DAY).sort((a, b) => a - b)
  const everyDays = Math.round(gaps[Math.floor(gaps.length / 2)])
  return { lastDays, everyDays, due: everyDays > 0 && lastDays >= everyDays * 0.9, times: trips.length }
}

export function daysAgo(days: number): string {
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 14) return `${days} days ago`
  if (days < 60) return `${Math.round(days / 7)} weeks ago`
  return `${Math.round(days / 30)} months ago`
}

export interface DueSuggestion {
  key: string
  name: string
  everyDays: number
  lastDays: number
}

/**
 * Things bought on a rhythm (3+ trips) that are about due again and aren't on
 * the list: "You usually buy Milk every 7 days. Add it?" Never added on its
 * own; "Not now" hides one until it's bought again or another round passes.
 */
export function dueSuggestions(
  learned: { key: string; name: string; boughtAt?: number[]; store?: string }[],
  onList: Set<string>,
  dismissed: Record<string, number>,
  now = Date.now(),
  max = 3,
): DueSuggestion[] {
  const out: (DueSuggestion & { over: number })[] = []
  for (const l of learned) {
    if (onList.has(l.key)) continue
    const r = rhythm(l.boughtAt, now)
    if (!r?.due || !r.everyDays) continue
    // Long overdue (3+ rounds missed) means they've likely stopped buying it.
    if (r.lastDays > r.everyDays * 3 + 7) continue
    const hidAt = dismissed[l.key]
    const lastBought = Math.max(...(l.boughtAt ?? [0]))
    if (hidAt && hidAt > lastBought && now - hidAt < r.everyDays * DAY) continue
    out.push({ key: l.key, name: l.name, everyDays: r.everyDays, lastDays: r.lastDays, over: r.lastDays / r.everyDays })
  }
  return out
    .sort((a, b) => b.over - a.over)
    .slice(0, max)
    .map(({ over: _over, ...s }) => s)
}

export function everyText(days: number): string {
  if (days === 1) return 'every day'
  if (days % 7 === 0 && days <= 28) return days === 7 ? 'every week' : `every ${days / 7} weeks`
  return `every ${days} days`
}
