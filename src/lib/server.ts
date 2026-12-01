/** Calls to the app's Firebase Functions (see functions/). */
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { app } from '../firebase'
import { findStores, lookupAisle, KrogerError } from '../../functions/src/kroger-api.ts'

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
}

// Kroger's firewall refuses searches from Google Cloud, so the app asks the
// server for a short-lived Kroger token and searches Kroger from the phone.
let access: { token: string; expiresAt: number } | null = null

async function krogerToken(): Promise<string> {
  if (!access || access.expiresAt < Date.now() + 60_000) {
    const call = httpsCallable<void, { token: string; expiresAt: number }>(functions, 'krogerAccess')
    access = (await call()).data
  }
  return access.token
}

/** Search Kroger from the device; on a refused token, get a new one once. */
async function direct<T>(run: (token: string) => Promise<T>): Promise<T> {
  try {
    return await run(await krogerToken())
  } catch (e) {
    if (!(e instanceof KrogerError) || e.status !== 401) throw e
    access = null
    return run(await krogerToken())
  }
}

/** Kroger's own error pages are HTML; keep messages short. */
function tidy(e: unknown): Error {
  const message = (e as Error).message ?? String(e)
  return new Error(/access denied/i.test(message) ? 'Kroger refused the search (Access Denied).' : message)
}

export async function findKrogerStores(zip: string): Promise<KrogerStore[]> {
  try {
    return await direct((t) => findStores(t, zip))
  } catch (e) {
    throw tidy(e)
  }
}

export async function krogerAisle(locationId: string, term: string): Promise<AisleResult | null> {
  try {
    return await direct((t) => lookupAisle(t, locationId, term))
  } catch (e) {
    throw tidy(e)
  }
}
