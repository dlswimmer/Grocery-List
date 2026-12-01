import { useState } from 'react'
import { signInWithGoogle } from '../lib/session'

export function SignIn() {
  const [error, setError] = useState<string | null>(null)
  return (
    <main className="center-screen">
      <div className="logo" aria-hidden>
        🛒
      </div>
      <h1>Grocery List</h1>
      <p className="muted">Shared lists that sync instantly between phones.</p>
      <button
        className="btn primary big"
        onClick={async () => {
          setError(null)
          setError(await signInWithGoogle())
        }}
      >
        Sign in with Google
      </button>
      {error && <p className="error">{error}</p>}
    </main>
  )
}
