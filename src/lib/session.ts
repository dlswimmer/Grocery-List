import { signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth'
import { auth, firebaseConfigured, googleProvider } from '../firebase'

export { firebaseConfigured }
export const isDemo = false

export function currentEmail(): string {
  return auth.currentUser?.email ?? ''
}

export function signOutUser() {
  return signOut(auth)
}

/** Popup sign-in, falling back to a redirect where popups are blocked. Returns an error message or null. */
export async function signInWithGoogle(): Promise<string | null> {
  try {
    await signInWithPopup(auth, googleProvider)
    return null
  } catch (e) {
    const code = (e as { code?: string }).code
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, googleProvider)
      return null
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null
    return (e as Error).message
  }
}
