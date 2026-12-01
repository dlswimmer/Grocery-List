import { HttpsError, onCall } from 'firebase-functions/https'
import { defineSecret, defineString } from 'firebase-functions/params'
import { setGlobalOptions } from 'firebase-functions'
import { findStores, lookupAisle, token } from './kroger.js'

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

async function krogerToken() {
  try {
    return await token(KROGER_CLIENT_ID.value(), KROGER_CLIENT_SECRET.value())
  } catch {
    throw new HttpsError('unavailable', "Couldn't reach Kroger. Check the app ID and secret.")
  }
}

/** King Soopers / Kroger stores near a ZIP code. */
export const krogerStores = onCall({ secrets: [KROGER_CLIENT_SECRET] }, async (req) => {
  requireUser(req.auth)
  const zip = String(req.data?.zip ?? '').trim()
  if (!/^\d{5}$/.test(zip)) throw new HttpsError('invalid-argument', 'Enter a 5-digit ZIP code.')
  return { stores: await findStores(await krogerToken(), zip) }
})

/** Which aisle an item is in at one Kroger store, plus its shelf price. */
export const krogerAisle = onCall({ secrets: [KROGER_CLIENT_SECRET] }, async (req) => {
  requireUser(req.auth)
  const locationId = String(req.data?.locationId ?? '')
  const term = String(req.data?.term ?? '').trim().slice(0, 100)
  if (!/^\w{1,20}$/.test(locationId) || !term) throw new HttpsError('invalid-argument', 'Missing store or item.')
  return { result: await lookupAisle(await krogerToken(), locationId, term) }
})
