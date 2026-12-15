import type { AdminStats, AisleResult, KrogerStore, ReceiptResult, RequestStatus, TagResult, TrackReport, RecipeResult, ConsentInfo } from '../lib/server'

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

export async function readReceipt(
  _images: { data: string; mediaType: string }[],
  _listId: string,
  _names: string[],
  _stores: string[],
): Promise<ReceiptResult | null> {
  return null
}

export async function adminStats(): Promise<AdminStats> {
  return {
    byDay: [],
    weekActive: 0,
    weekInstalled: 0,
    versions: [],
    events: {
      addSuggested: 0,
      addTyped: 0,
      addPhoto: 0,
      addVoice: 0,
      checked: 0,
      cleared: 0,
      editCategory: 0,
      editAisle: 0,
      inviteSent: 0,
      photoNone: 0,
      photoFailed: 0,
    },
    errors: [],
    signIn: { google: 0, email: 0, notYet: 0 },
    feedback: [],
    totals: { users: 0, lists: 0, items: 0 },
    photosByDay: [],
    photoCap: 0,
    users: [],
    requests: [],
  }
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
export async function track(_report: TrackReport) {
  return { ok: true }
}
export async function sendFeedback(_text: string, _version: string, _installed: boolean) {
  return { ok: true }
}
export async function adminFeedbackDone(_id: string) {
  return { ok: true }
}

export async function readRecipe(_url: string): Promise<RecipeResult> {
  throw new Error("The demo can't open links. Paste the ingredients instead.")
}

/** Connecting Claude needs the real server. */
export async function connectInfo(_r: string): Promise<ConsentInfo> {
  throw new Error('Connecting Claude only works in the real app.')
}
export async function connectAnswer(_r: string, _allow: boolean): Promise<{ redirect: string }> {
  throw new Error('Connecting Claude only works in the real app.')
}
