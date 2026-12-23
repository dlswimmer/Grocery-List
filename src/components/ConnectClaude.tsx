import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { connectAnswer, connectInfo, type ConsentInfo } from '../lib/server'
import { signOutUser } from '../lib/session'
import { forgetConnect } from '../lib/connect'

/** "Allow Claude to use your grocery lists?" after Claude's connector sends someone here. */
export function ConnectClaude({ user, r, onDone }: { user: Pick<User, 'email'>; r: string; onDone: () => void }) {
  const [info, setInfo] = useState<ConsentInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    connectInfo(r).then(setInfo, (e: Error) => setError(e.message))
  }, [r])

  const answer = (allow: boolean) => {
    setBusy(true)
    connectAnswer(r, allow).then(
      ({ redirect }) => {
        forgetConnect()
        window.location.assign(redirect)
      },
      (e: Error) => {
        setBusy(false)
        setError(e.message)
      },
    )
  }

  const leave = () => {
    forgetConnect()
    window.history.replaceState(null, '', '/')
    onDone()
  }

  if (error) {
    return (
      <main className="center-screen">
        <h1>Couldn't connect</h1>
        <p className="error">{error}</p>
        <button className="btn" onClick={leave}>
          Go to my lists
        </button>
      </main>
    )
  }
  if (!info) return <main className="center-screen muted">Loading…</main>
  return (
    <main className="center-screen">
      <h1>Connect Claude to your grocery lists?</h1>
      <p>
        <strong>{info.clientName}</strong> wants to see your lists and add or remove items on them, as{' '}
        <strong>{user.email}</strong>.
      </p>
      <p className="muted small">
        You'll go back to <strong>{info.redirectHost}</strong>. You can disconnect any time by removing the connector in
        Claude.
      </p>
      <button className="btn primary" disabled={busy} onClick={() => answer(true)}>
        Allow
      </button>
      <button className="btn" disabled={busy} onClick={() => answer(false)}>
        Cancel
      </button>
      <button className="link" disabled={busy} onClick={() => void signOutUser()}>
        Use a different account
      </button>
    </main>
  )
}
