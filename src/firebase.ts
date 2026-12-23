import { initializeApp } from 'firebase/app'
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
} from 'firebase/auth'
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'

const env = import.meta.env

const useEmulators = env.VITE_USE_EMULATORS === 'true'

export const firebaseConfigured =
  useEmulators || Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID)

export const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY ?? 'missing',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: useEmulators ? 'demo-grocery' : (env.VITE_FIREBASE_PROJECT_ID ?? 'missing'),
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
})

/**
 * On opening, Firebase Auth re-checks the signed-in account with Google
 * (accounts:lookup) and shows nothing until that answers. With one bar of
 * signal in a store the request hangs for its full 30 second timeout, and the
 * app sits on a blank "Loading…". Give up on that check after a few seconds:
 * Auth then treats it like being offline and keeps the account it saved on
 * this phone, so the list opens from the phone's copy.
 */
const ACCOUNT_CHECK_TIMEOUT_MS = 3000
if (typeof window !== 'undefined' && typeof window.fetch === 'function' && typeof AbortController !== 'undefined') {
  const realFetch = window.fetch.bind(window)
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.includes('/accounts:lookup')) return realFetch(input, init)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), ACCOUNT_CHECK_TIMEOUT_MS)
    init?.signal?.addEventListener('abort', () => controller.abort())
    return realFetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer))
  }
}

export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

// Offline cache: the list keeps working (and syncs later) with bad signal in the store.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})

// Local development against `npm run emulators` (no real Firebase project needed).
if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  // Lets automated tests sign in as a fake Google user without the popup.
  Object.assign(window, {
    emulatorSignIn: (email: string) =>
      signInWithCredential(
        auth,
        GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })),
      ),
  })
}
