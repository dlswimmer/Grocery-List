import type { AdminStats, AisleResult, KrogerStore, RequestStatus, TagResult } from '../lib/server'

// The demo has no server; King Soopers aisles in the demo are sample data.
export const serverAvailable = false
export async function findKrogerStores(_zip: string): Promise<KrogerStore[]> {
  return []
}
export async function krogerAisle(_locationId: string, _term: string, _category = '', _upc = ''): Promise<AisleResult | null> {
  return null
}
export async function readTag(_image: string, _mediaType: string, _listId: string): Promise<TagResult | null> {
  return null
}

export async function adminStats(): Promise<AdminStats> {
  return { totals: { users: 0, lists: 0, items: 0 }, photosByDay: [], photoCap: 0, users: [], requests: [] }
}
export async function adminInvite(_email: string) {
  return { ok: true }
}
export async function adminRemoveUser(_email: string) {
  return { removedFromLists: 0 }
}
export async function adminDeclineRequest(_email: string) {
  return { ok: true }
}
export async function requestInvite(_email = '', _note = ''): Promise<{ status: RequestStatus }> {
  return { status: 'requested' }
}
export async function photoAvailable(_listId: string) {
  return false
}
