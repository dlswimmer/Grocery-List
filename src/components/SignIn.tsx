import { useState } from 'react'
import { signInWithPopup, signInWithRedirect } from 'firebase/auth'
import { auth, googleProvider } from '../firebase'

export function SignIn() {
  const [error, setError] = useState<string | null>(null)
  const signIn = async () => {
    setError(null)
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, googleProvider)
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError((e as Error).message)
      }
    }
  }
  return (
    <main className="center-screen">
      <div className="logo" aria-hidden>
        🛒
      </div>
      <h1>Grocery List</h1>
      <p className="muted">Shared lists that sync instantly between phones.</p>
      <button className="btn primary big" onClick={signIn}>
        Sign in with Google
      </button>
      {error && <p className="error">{error}</p>}
    </main>
  )
}
