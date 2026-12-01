import { useEffect, useState } from 'react'
import { disablePush, enablePush, pushState, type PushState } from '../lib/push'

const HELP: Record<PushState, string> = {
  unsupported: "This browser can't show notifications from the app.",
  'needs-install':
    'On iPhone, add the app to your Home Screen first (Share → Add to Home Screen), then turn this on from there.',
  off: "Get a notification on this phone when someone's heading to the store, so you can add what you need.",
  on: "This phone gets a notification when someone's heading to the store.",
  blocked: 'Notifications are blocked for this site. Allow them in your browser or phone settings, then come back.',
}

/** Turn "heading to the store" notifications on or off for this device. */
export function NotificationToggle() {
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void pushState().then(setState)
  }, [])

  if (!state) return null
  const toggle = async () => {
    setBusy(true)
    setError(null)
    try {
      setState(await (state === 'on' ? disablePush() : enablePush()))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const canToggle = state === 'on' || state === 'off'
  return (
    <div className="notify">
      {canToggle && (
        <label className="switch-row">
          <input type="checkbox" checked={state === 'on'} disabled={busy} onChange={() => void toggle()} />
          <span>Notifications on this phone</span>
        </label>
      )}
      <p className="muted small">{HELP[state]}</p>
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
