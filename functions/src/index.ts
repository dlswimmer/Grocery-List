import { HttpsError, onCall } from 'firebase-functions/https'
import { defineSecret, defineString } from 'firebase-functions/params'
import { setGlobalOptions } from 'firebase-functions'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { BASE_HEADERS, findStores, KrogerError, lookupAisle, resetTokenCache, token } from './kroger.js'
import { firstName, headingOutMessage, notifyMembers } from './push.js'
import Anthropic from '@anthropic-ai/sdk'
import { MEDIA_TYPES, readShelfTag, type MediaType } from './shelf-tag.js'
import { readReceiptPhotos } from './receipt.js'
import { countPhoto, DAILY_PHOTO_CAP } from './usage.js'
import { fetchRecipe, RecipeError } from './recipe.js'
export {
  adminStats,
  adminInvite,
  adminRemoveUser,
  adminDeclineRequest,
  adminFeedbackDone,
  requestInvite,
} from './admin.js'
export { track, sendFeedback } from './metrics.js'
export { mcp, mcpConsent } from './mcp.js'
import { bump } from './metrics.js'

initializeApp()

setGlobalOptions({ region: 'us-central1', maxInstances: 2 })

// Set once with: npx firebase-tools functions:secrets:set KROGER_CLIENT_SECRET
const KROGER_CLIENT_SECRET = defineSecret('KROGER_CLIENT_SECRET')
// Not secret; asked for on first deploy (or set in functions/.env).
const KROGER_CLIENT_ID = defineString('KROGER_CLIENT_ID')
// Kroger's firewall refuses searches from Google Cloud, so they go through a
// small Cloudflare Worker (relay/kroger-relay.js). Sign-in still goes direct.
const KROGER_RELAY_URL = defineString('KROGER_RELAY_URL')
const KROGER_RELAY_KEY = defineSecret('KROGER_RELAY_KEY')

/** fetch, but sent through the relay. */
const viaRelay: typeof fetch = (input, init) => {
  const url = String(input).replace('https://api.kroger.com', KROGER_RELAY_URL.value().replace(/\/$/, ''))
  return fetch(url, { ...init, headers: { ...(init?.headers as Record<string, string>), 'X-Relay-Key': KROGER_RELAY_KEY.value() } })
}

function requireUser(auth: { token: { email?: string; email_verified?: boolean } } | undefined) {
  if (!auth?.token.email || auth.token.email_verified !== true) {
    throw new HttpsError('unauthenticated', 'Sign in with Google first.')
  }
}

/** Invite-only: the caller's email must be in allowedUsers (see firestore.rules). */
async function requireInvited(auth: Parameters<typeof requireUser>[0]) {
  requireUser(auth)
  const email = auth!.token.email!.toLowerCase()
  const invite = await getFirestore().collection('allowedUsers').doc(email).get()
  if (!invite.exists) throw new HttpsError('permission-denied', 'This app is invite only.')
}

async function krogerToken() {
  try {
    return await token(KROGER_CLIENT_ID.value(), KROGER_CLIENT_SECRET.value())
  } catch (e) {
    console.error('Kroger sign-in failed', e)
    throw new HttpsError('unavailable', "Couldn't reach Kroger. Check the app ID and secret.")
  }
}

/**
 * Run a Kroger request with a signed-in token. If Kroger refuses it (401/403),
 * sign in again once: a cached token can predate a change to the app's access.
 * Failures become a message the app can show (instead of "INTERNAL").
 */
async function fromKroger<T>(what: string, run: (auth: string) => Promise<T>): Promise<T> {
  try {
    try {
      return await run(await krogerToken())
    } catch (e) {
      if (!(e instanceof KrogerError) || (e.status !== 401 && e.status !== 403)) throw e
      resetTokenCache()
      return await run(await krogerToken())
    }
  } catch (e) {
    if (e instanceof HttpsError) throw e
    console.error(`Kroger ${what} failed`, e)
    const message = /access denied/i.test((e as Error).message)
      ? 'Kroger refused the search (Access Denied).'
      : (e as Error).message
    throw new HttpsError('unavailable', `Kroger ${what} didn't work: ${message}`)
  }
}

/** King Soopers / Kroger stores near a ZIP code. */
export const krogerStores = onCall({ secrets: [KROGER_CLIENT_SECRET, KROGER_RELAY_KEY] }, async (req) => {
  await requireInvited(req.auth)
  const zip = String(req.data?.zip ?? '').trim()
  if (!/^\d{5}$/.test(zip)) throw new HttpsError('invalid-argument', 'Enter a 5-digit ZIP code.')
  return { stores: await fromKroger('store search', (auth) => findStores(auth, zip, viaRelay, BASE_HEADERS)) }
})

/** Which aisle an item is in at one Kroger store, plus its shelf price. */
export const krogerAisle = onCall({ secrets: [KROGER_CLIENT_SECRET, KROGER_RELAY_KEY] }, async (req) => {
  await requireInvited(req.auth)
  const locationId = String(req.data?.locationId ?? '')
  const term = String(req.data?.term ?? '').trim().slice(0, 100)
  const category = String(req.data?.category ?? '').slice(0, 60)
  const upc = String(req.data?.upc ?? '').replace(/\D/g, '').slice(0, 14)
  if (!/^\w{1,20}$/.test(locationId) || !term) throw new HttpsError('invalid-argument', 'Missing store or item.')
  return { result: await fromKroger('product search', (auth) => lookupAisle(auth, locationId, term, viaRelay, BASE_HEADERS, category, upc)) }
})

/**
 * Which Claude key pays for a photo on this list: the caller's own saved key,
 * else the key the list's owner saved (so a household shares the owner's key).
 */
async function photoKey(uid: string, email: string, listId: string): Promise<{ key: string; payer: string }> {
  const db = getFirestore()
  const keyOf = async (id: string) => {
    const k = (await db.collection('userKeys').doc(id).get()).data()?.key
    return typeof k === 'string' && k.trim() ? k.trim() : null
  }
  const own = await keyOf(uid)
  if (own) return { key: own, payer: uid }
  const list = (await db.collection('lists').doc(listId).get()).data() as
    | { ownerId?: string; memberEmails?: string[] }
    | undefined
  if (!list?.memberEmails?.includes(email)) throw new HttpsError('permission-denied', "You're not on that list.")
  const owners = list.ownerId ? await keyOf(list.ownerId) : null
  if (owners) return { key: owners, payer: list.ownerId! }
  throw new HttpsError(
    'failed-precondition',
    'Photo reading needs a Claude API key. Add one in Your lists → Photo reading.',
  )
}

/** Whether 📷 can be used on this list (a key is saved by you or the list's owner). */
export const photoAvailable = onCall(async (req) => {
  await requireInvited(req.auth)
  const listId = String(req.data?.listId ?? '')
  if (!/^[\w-]{1,40}$/.test(listId)) throw new HttpsError('invalid-argument', 'Missing list.')
  try {
    await photoKey(req.auth!.uid, req.auth!.token.email!.toLowerCase(), listId)
    return { ok: true }
  } catch {
    return { ok: false }
  }
})

/** Read a shelf tag or product photo: name, brand, price and section. */
export const readTag = onCall({ timeoutSeconds: 120 }, async (req) => {
  await requireInvited(req.auth)
  const listId = String(req.data?.listId ?? '')
  if (!/^[\w-]{1,40}$/.test(listId)) throw new HttpsError('invalid-argument', 'Missing list.')
  const { key: apiKey, payer } = await photoKey(req.auth!.uid, req.auth!.token.email!.toLowerCase(), listId)
  const image = String(req.data?.image ?? '')
  const mediaType = String(req.data?.mediaType ?? '') as MediaType
  if (!MEDIA_TYPES.includes(mediaType) || !image || !/^[A-Za-z0-9+/=]+$/.test(image)) {
    throw new HttpsError('invalid-argument', 'Missing photo.')
  }
  // The app shrinks photos first; this is about 3 MB of image.
  if (image.length > 4_000_000) throw new HttpsError('invalid-argument', 'That photo is too large.')
  if (!(await countPhoto(payer))) {
    throw new HttpsError('resource-exhausted', `That Claude key has read ${DAILY_PHOTO_CAP} photos today, the daily limit. Try again tomorrow.`)
  }
  try {
    const result = await readShelfTag(new Anthropic({ apiKey }), image, mediaType)
    if (!result) await bump({ photoNone: 1 }).catch(() => undefined)
    return { result }
  } catch (e) {
    console.error('Reading shelf tag failed', e)
    await bump({ photoFailed: 1 }).catch(() => undefined)
    if (e instanceof Anthropic.RateLimitError) throw new HttpsError('resource-exhausted', 'Too many photos at once. Try again in a minute.')
    if (e instanceof Anthropic.AuthenticationError) throw new HttpsError('failed-precondition', 'That Claude API key was refused. Check it in Your lists → Photo reading.')
    throw new HttpsError('unavailable', "Couldn't read the photo. Try again.")
  }
})

/**
 * Read a store receipt (1 to 3 photos of the same receipt) and match its lines
 * to names on the list. Each photo counts against the key's daily cap.
 */
export const readReceipt = onCall({ timeoutSeconds: 180, memory: '512MiB' }, async (req) => {
  await requireInvited(req.auth)
  const listId = String(req.data?.listId ?? '')
  if (!/^[\w-]{1,40}$/.test(listId)) throw new HttpsError('invalid-argument', 'Missing list.')
  const { key: apiKey, payer } = await photoKey(req.auth!.uid, req.auth!.token.email!.toLowerCase(), listId)
  const raw = Array.isArray(req.data?.images) ? (req.data.images as unknown[]) : []
  const images = raw.slice(0, 3).map((i) => {
    const { data, mediaType } = (i ?? {}) as { data?: unknown; mediaType?: unknown }
    return { data: String(data ?? ''), mediaType: String(mediaType ?? '') as MediaType }
  })
  if (!images.length || images.some((i) => !MEDIA_TYPES.includes(i.mediaType) || !i.data || !/^[A-Za-z0-9+/=]+$/.test(i.data))) {
    throw new HttpsError('invalid-argument', 'Missing photo.')
  }
  if (images.some((i) => i.data.length > 4_000_000) || images.reduce((n, i) => n + i.data.length, 0) > 9_000_000) {
    throw new HttpsError('invalid-argument', 'Those photos are too large.')
  }
  const strings = (v: unknown, max: number, len: number) =>
    (Array.isArray(v) ? v : []).map((x) => String(x ?? '').trim().slice(0, len)).filter(Boolean).slice(0, max)
  const names = [...new Set(strings(req.data?.names, 400, 80))]
  const stores = strings(req.data?.stores, 20, 60)
  for (let n = 0; n < images.length; n++) {
    if (!(await countPhoto(payer))) {
      throw new HttpsError('resource-exhausted', `That Claude key has read ${DAILY_PHOTO_CAP} photos today, the daily limit. Try again tomorrow.`)
    }
  }
  try {
    const result = await readReceiptPhotos(new Anthropic({ apiKey }), images, names, stores)
    if (!result) await bump({ photoNone: 1 }).catch(() => undefined)
    return { result }
  } catch (e) {
    console.error('Reading receipt failed', e)
    await bump({ photoFailed: 1 }).catch(() => undefined)
    if (e instanceof Anthropic.RateLimitError) throw new HttpsError('resource-exhausted', 'Too many photos at once. Try again in a minute.')
    if (e instanceof Anthropic.AuthenticationError) throw new HttpsError('failed-precondition', 'That Claude API key was refused. Check it in Your lists → Photo reading.')
    throw new HttpsError('unavailable', "Couldn't read the receipt. Try again.")
  }
})

/** "I'm heading to Costco": notify the list's other members. */
export const headingOut = onCall(async (req) => {
  requireUser(req.auth)
  const me = req.auth!.token.email!.toLowerCase()
  const listId = String(req.data?.listId ?? '')
  const store = String(req.data?.store ?? '').slice(0, 100)
  if (!/^[\w-]{1,40}$/.test(listId)) throw new HttpsError('invalid-argument', 'Missing list.')
  const snap = await getFirestore().collection('lists').doc(listId).get()
  const list = snap.data() as { name?: string; memberEmails?: string[] } | undefined
  if (!list?.memberEmails?.includes(me)) throw new HttpsError('permission-denied', "You're not on that list.")
  const others = list.memberEmails.filter((e) => e !== me)
  const who = firstName(req.auth!.token.name as string | undefined, me)
  return notifyMembers(others, headingOutMessage(who, store, list.name ?? 'the list'))
})

/** Read a recipe page's name and ingredients from a link (no Claude key needed). */
export const readRecipe = onCall({ timeoutSeconds: 30 }, async (req) => {
  await requireInvited(req.auth)
  const url = String(req.data?.url ?? '').trim()
  if (!url || url.length > 2000) throw new HttpsError('invalid-argument', 'Paste a link to a recipe.')
  try {
    return { result: await fetchRecipe(url) }
  } catch (e) {
    if (e instanceof RecipeError) throw new HttpsError('failed-precondition', e.message)
    console.error('Reading recipe failed', url, e)
    throw new HttpsError('unavailable', "Couldn't open that page. Copy the ingredients and paste them instead.")
  }
})
