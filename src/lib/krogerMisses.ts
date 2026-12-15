import { itemKey } from './text'

/**
 * Names Kroger had no aisle for ("Ham hocks", "Double AA batteries"), per
 * store, so they aren't searched again every time the list opens. Kept on
 * this phone for a few days, then tried once more (stock changes).
 */
const KEY = 'krogerMisses'
const RETRY_AFTER = 3 * 24 * 60 * 60 * 1000

function load(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}

export function recentlyMissed(locationId: string, name: string, now = Date.now()): boolean {
  const at = load()[`${locationId}:${itemKey(name)}`]
  return typeof at === 'number' && now - at < RETRY_AFTER
}

export function rememberMiss(locationId: string, name: string, now = Date.now()) {
  const all = load()
  for (const [k, at] of Object.entries(all)) if (now - at >= RETRY_AFTER) delete all[k]
  all[`${locationId}:${itemKey(name)}`] = now
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // Storage full or blocked: we'll just look it up again next time.
  }
}
