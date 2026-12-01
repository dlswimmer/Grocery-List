import { HttpsError, onCall } from 'firebase-functions/https'
import { defineSecret, defineString } from 'firebase-functions/params'
import { setGlobalOptions } from 'firebase-functions'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { BASE_HEADERS, findStores, KrogerError, lookupAisle, resetTokenCache, token, tokenExpiry } from './kroger.js'
import { firstName, headingOutMessage, notifyMembers } from './push.js'

initializeApp()

setGlobalOptions({ region: 'us-central1', maxInstances: 2 })

// Set once with: npx firebase-tools functions:secrets:set KROGER_CLIENT_SECRET
const KROGER_CLIENT_SECRET = defineSecret('KROGER_CLIENT_SECRET')
// Not secret; asked for on first deploy (or set in functions/.env).
const KROGER_CLIENT_ID = defineString('KROGER_CLIENT_ID')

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
    throw new HttpsError('unavailable', `Kroger ${what} didn't work: ${(e as Error).message}`)
  }
}

/** King Soopers / Kroger stores near a ZIP code. */
export const krogerStores = onCall({ secrets: [KROGER_CLIENT_SECRET] }, async (req) => {
  await requireInvited(req.auth)
  const zip = String(req.data?.zip ?? '').trim()
  if (!/^\d{5}$/.test(zip)) throw new HttpsError('invalid-argument', 'Enter a 5-digit ZIP code.')
  return { stores: await fromKroger('store search', (auth) => findStores(auth, zip, fetch, BASE_HEADERS)) }
})

/** Which aisle an item is in at one Kroger store, plus its shelf price. */
export const krogerAisle = onCall({ secrets: [KROGER_CLIENT_SECRET] }, async (req) => {
  await requireInvited(req.auth)
  const locationId = String(req.data?.locationId ?? '')
  const term = String(req.data?.term ?? '').trim().slice(0, 100)
  if (!/^\w{1,20}$/.test(locationId) || !term) throw new HttpsError('invalid-argument', 'Missing store or item.')
  return { result: await fromKroger('product search', (auth) => lookupAisle(auth, locationId, term, fetch, BASE_HEADERS)) }
})

/**
 * A short-lived Kroger token so the app can search Kroger directly: Kroger's
 * firewall refuses searches from Google Cloud but not from phones. The token
 * only reads public product and store data (scope product.compact).
 */
export const krogerAccess = onCall({ secrets: [KROGER_CLIENT_SECRET] }, async (req) => {
  await requireInvited(req.auth)
  const value = await krogerToken()
  return { token: value, expiresAt: tokenExpiry() }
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
