/** Calls to the app's Firebase Functions (see functions/). */
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { app } from '../firebase'

export const serverAvailable = true

const functions = getFunctions(app, 'us-central1')
if (import.meta.env.VITE_USE_EMULATORS === 'true') connectFunctionsEmulator(functions, '127.0.0.1', 5001)

export interface KrogerStore {
  locationId: string
  name: string
  address: string
}

export interface AisleResult {
  aisle: string
  product: string
  price: number | null
  /** The app's category for the product found ('' or missing if unknown). */
  category?: string
}

export async function findKrogerStores(zip: string): Promise<KrogerStore[]> {
  const call = httpsCallable<{ zip: string }, { stores: KrogerStore[] }>(functions, 'krogerStores')
  return (await call({ zip })).data.stores
}

export async function krogerAisle(
  locationId: string,
  term: string,
  category = '',
  upc = '',
): Promise<AisleResult | null> {
  const call = httpsCallable<
    { locationId: string; term: string; category: string; upc: string },
    { result: AisleResult | null }
  >(functions, 'krogerAisle')
  return (await call({ locationId, term, category, upc })).data.result
}

export interface TagResult {
  name: string
  /** Brand and variety, e.g. "Tostitos Scoops" ("" if unclear). */
  brand: string
  /** UPC digits, or the store's item number ("" if none was readable). */
  code: string
  price: number | null
  category: string
}

/** Read a shelf tag or product photo (base64, no data: prefix). */
export async function readTag(image: string, mediaType: string, listId: string): Promise<TagResult | null> {
  const call = httpsCallable<{ image: string; mediaType: string; listId: string }, { result: TagResult | null }>(
    functions,
    'readTag',
    { timeout: 120_000 },
  )
  return (await call({ image, mediaType, listId })).data.result
}

export interface ReceiptLine {
  /** As printed, e.g. "GV WHL MLK 1G". */
  text: string
  /** A name from the list when onList, else a general name. */
  name: string
  onList: boolean
  quantity: number
  /** Dollars paid for the whole line. */
  price: number
  category: string
}

export interface ReceiptResult {
  /** Store name as printed. */
  store: string
  /** YYYY-MM-DD, or "". */
  date: string
  total: number | null
  lines: ReceiptLine[]
}

/** Read a receipt (1 to 3 photos) and match its lines to `names` from the list. */
export async function readReceipt(
  images: { data: string; mediaType: string }[],
  listId: string,
  names: string[],
  stores: string[],
): Promise<ReceiptResult | null> {
  const call = httpsCallable<
    { images: { data: string; mediaType: string }[]; listId: string; names: string[]; stores: string[] },
    { result: ReceiptResult | null }
  >(functions, 'readReceipt', { timeout: 180_000 })
  return (await call({ images, listId, names, stores })).data.result
}

export interface AdminUser {
  email: string
  admin: boolean
  invitedBy: string
  invitedAt: number | null
  lastActive: number | null
  disabled: boolean
  listsOwned: number
  listsJoined: number
  hasKey: boolean
  photos30: number
}

export interface UsageEvents {
  addSuggested: number
  addTyped: number
  addPhoto: number
  addVoice: number
  checked: number
  cleared: number
  editCategory: number
  editAisle: number
  inviteSent: number
  photoNone: number
  photoFailed: number
}

export interface Feedback {
  id: string
  email: string
  text: string
  at: number | null
}

export interface AdminStats {
  byDay: { day: string; active: number; added: number; checked: number; errors: number }[]
  weekActive: number
  weekInstalled: number
  versions: { version: string; people: number }[]
  events: UsageEvents
  errors: { message: string; count: number; last: number; version: string }[]
  signIn: { google: number; email: number; notYet: number }
  feedback: Feedback[]
  totals: { users: number; lists: number; items: number }
  photosByDay: { day: string; photos: number }[]
  photoCap: number
  users: AdminUser[]
  requests: { email: string; requestedBy: string; requestedAt: number | null; note: string }[]
}

const call = async <In, Out>(name: string, data: In): Promise<Out> =>
  (await httpsCallable<In, Out>(functions, name)(data)).data

/** General usage for the admin screen (no list contents). */
export const adminStats = () => call<Record<string, never>, AdminStats>('adminStats', {})
export const adminInvite = (email: string) => call<{ email: string }, { ok: boolean }>('adminInvite', { email })
export const adminRemoveUser = (email: string) =>
  call<{ email: string }, { removedFromLists: number }>('adminRemoveUser', { email })
export const adminDeclineRequest = (email: string) =>
  call<{ email: string }, { ok: boolean }>('adminDeclineRequest', { email })

export type RequestStatus = 'requested' | 'already-in' | 'already-requested'
/** Ask the admin to invite `email` (or yourself, if you're not in yet). */
export const requestInvite = (email = '', note = '') =>
  call<{ email: string; note: string }, { status: RequestStatus }>('requestInvite', { email, note })

/** Whether 📷 works on this list (you or its owner saved a Claude key). */
export const photoAvailable = async (listId: string) =>
  (await call<{ listId: string }, { ok: boolean }>('photoAvailable', { listId })).ok

export interface TrackReport {
  counts: Partial<UsageEvents>
  errors: string[]
  installed: boolean
  version: string
}
/** General usage counts (see lib/metrics.ts). */
export const track = (report: TrackReport) => call<TrackReport, { ok: boolean }>('track', report)

/** A suggestion or comment for the admin. */
export const sendFeedback = (text: string, version: string, installed: boolean) =>
  call<{ text: string; version: string; installed: boolean }, { ok: boolean }>('sendFeedback', {
    text,
    version,
    installed,
  })
export const adminFeedbackDone = (id: string) => call<{ id: string }, { ok: boolean }>('adminFeedbackDone', { id })

export interface RecipeResult {
  name: string
  /** Ingredient lines as the page writes them. */
  ingredients: string[]
  servings: string
}
/** A recipe's name and ingredients, read from a link to its page. */
export const readRecipe = async (url: string) =>
  (await call<{ url: string }, { result: RecipeResult }>('readRecipe', { url })).result

export interface ConsentInfo {
  clientName: string
  redirectHost: string
}
/** The /connect page: who's asking to connect, and the answer. */
export const connectInfo = (r: string) => call<{ r: string; action: 'info' }, ConsentInfo>('mcpConsent', { r, action: 'info' })
export const connectAnswer = (r: string, allow: boolean) =>
  call<{ r: string; action: 'allow' | 'deny' }, { redirect: string }>('mcpConsent', { r, action: allow ? 'allow' : 'deny' })
