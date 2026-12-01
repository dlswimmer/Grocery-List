import type { AisleResult, KrogerStore } from '../lib/server'

// The demo has no server; King Soopers aisles in the demo are sample data.
export const serverAvailable = false
export async function findKrogerStores(_zip: string): Promise<KrogerStore[]> {
  return []
}
export async function krogerAisle(_locationId: string, _term: string, _category = ''): Promise<AisleResult | null> {
  return null
}
