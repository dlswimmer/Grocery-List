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
