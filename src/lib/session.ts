import {
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth'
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

const LINK_EMAIL = 'emailForSignIn'

/** Email a one-time sign-in link (for people without a Google account). */
export async function sendSignInLink(email: string): Promise<string | null> {
  try {
    await sendSignInLinkToEmail(auth, email.trim(), { url: window.location.origin, handleCodeInApp: true })
    try {
      localStorage.setItem(LINK_EMAIL, email.trim())
    } catch {
      /* they'll be asked for it again */
    }
    return null
  } catch (e) {
    return (e as Error).message
  }
}

/** The email a link was sent to from this browser, if any. */
export function pendingLinkEmail(): string {
  try {
    return localStorage.getItem(LINK_EMAIL) ?? ''
  } catch {
    return ''
  }
}

export function isSignInLink(url: string) {
  return isSignInWithEmailLink(auth, url)
}

/**
 * Finish signing in with an emailed link: the page's own URL, or a link pasted
 * in (an installed iPhone app can't receive the link directly).
 */
export async function finishSignInLink(email: string, url: string): Promise<string | null> {
  try {
    await signInWithEmailLink(auth, email.trim(), url.trim())
    try {
      localStorage.removeItem(LINK_EMAIL)
    } catch {
      /* ignore */
    }
    if (url === window.location.href) window.history.replaceState(null, '', window.location.pathname)
    return null
  } catch (e) {
    const code = (e as { code?: string }).code
    if (code === 'auth/invalid-action-code') return 'That sign-in link has expired or was already used. Send a new one.'
    if (code === 'auth/invalid-email') return "That email doesn't match the one the link was sent to."
    return (e as Error).message
  }
}
