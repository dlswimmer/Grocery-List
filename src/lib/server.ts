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
}

export async function findKrogerStores(zip: string): Promise<KrogerStore[]> {
  const call = httpsCallable<{ zip: string }, { stores: KrogerStore[] }>(functions, 'krogerStores')
  return (await call({ zip })).data.stores
}

export async function krogerAisle(locationId: string, term: string, category = ''): Promise<AisleResult | null> {
  const call = httpsCallable<{ locationId: string; term: string; category: string }, { result: AisleResult | null }>(
    functions,
    'krogerAisle',
  )
  return (await call({ locationId, term, category })).data.result
}
