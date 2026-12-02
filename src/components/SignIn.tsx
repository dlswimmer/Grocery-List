import { useEffect, useState } from 'react'
import { finishSignInLink, isSignInLink, pendingLinkEmail, sendSignInLink, signInWithGoogle } from '../lib/session'

export function SignIn() {
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<'choose' | 'email' | 'sent' | 'confirm'>(() =>
    isSignInLink(window.location.href) ? 'confirm' : pendingLinkEmail() ? 'sent' : 'choose',
  )
  const [email, setEmail] = useState(pendingLinkEmail)
  const [pasted, setPasted] = useState('')
  const [busy, setBusy] = useState(false)

  // Opened from the emailed link on the same browser: finish right away.
  useEffect(() => {
    const saved = pendingLinkEmail()
    if (isSignInLink(window.location.href) && saved) {
      setBusy(true)
      void finishSignInLink(saved, window.location.href).then((e) => {
        setBusy(false)
        setError(e)
      })
    }
  }, [])

  const go = async (fn: () => Promise<string | null>, next?: typeof mode) => {
    setError(null)
    setBusy(true)
    const e = await fn()
    setBusy(false)
    setError(e)
    if (!e && next) setMode(next)
  }

  return (
    <main className="center-screen">
      <div className="logo" aria-hidden>
        🛒
      </div>
      <h1>Grocery List</h1>
      <p className="muted">Shared lists that sync instantly between phones.</p>

      {mode === 'choose' && (
        <>
          <button className="btn primary big" onClick={() => void go(signInWithGoogle)}>
            Sign in with Google
          </button>
          <button className="btn" onClick={() => setMode('email')}>
            Sign in with email instead
          </button>
        </>
      )}

      {mode === 'email' && (
        <form
          className="form sign-in-email"
          onSubmit={(e) => {
            e.preventDefault()
            void go(() => sendSignInLink(email), 'sent')
          }}
        >
          <label>
            Your email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoCapitalize="off" autoFocus />
          </label>
          <button className="btn primary" type="submit" disabled={busy || !email.trim()}>
            Email me a sign-in link
          </button>
          <button className="btn small" type="button" onClick={() => setMode('choose')}>
            Back
          </button>
        </form>
      )}

      {mode === 'sent' && (
        <form
          className="form sign-in-email"
          onSubmit={(e) => {
            e.preventDefault()
            void go(() => finishSignInLink(email, pasted))
          }}
        >
          <p>
            We sent a sign-in link to <strong>{email}</strong>. Open it on this phone. (Check spam if it's not there in a
            minute.)
          </p>
          <p className="muted small">
            Using the app from your home screen? Press and hold the link in the email, copy it, and paste it here:
          </p>
          <input value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Paste the link" aria-label="Sign-in link" />
          <button className="btn primary" type="submit" disabled={busy || !pasted.trim()}>
            Sign in
          </button>
          <button className="btn small" type="button" onClick={() => setMode('email')}>
            Use a different email
          </button>
        </form>
      )}

      {mode === 'confirm' && !busy && (
        <form
          className="form sign-in-email"
          onSubmit={(e) => {
            e.preventDefault()
            void go(() => finishSignInLink(email, window.location.href))
          }}
        >
          <label>
            Confirm the email the link was sent to
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoCapitalize="off" />
          </label>
          <button className="btn primary" type="submit" disabled={!email.trim()}>
            Sign in
          </button>
        </form>
      )}
      {busy && <p className="muted">One moment…</p>}
      {error && <p className="error">{error}</p>}
    </main>
  )
}
