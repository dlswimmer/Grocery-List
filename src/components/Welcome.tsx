import { useState } from 'react'
import { isInstalled, isIos } from '../lib/install'
import { Sheet } from './Sheet'

const SEEN = 'welcomeSeen'

function seen() {
  try {
    return localStorage.getItem(SEEN) === '1'
  } catch {
    return true
  }
}

/** A short how-to, shown once on each phone. */
export function Welcome() {
  const [open, setOpen] = useState(() => !seen())
  if (!open) return null
  const close = () => {
    setOpen(false)
    try {
      localStorage.setItem(SEEN, '1')
    } catch {
      /* ignore */
    }
  }
  return (
    <Sheet title="Welcome!" onClose={close}>
      <ol className="welcome-steps">
        <li>
          <strong>Add something:</strong> type it in the box at the top, like <em>milk</em>, and tap <em>Add</em>.
        </li>
        <li>
          <strong>At the store:</strong> tap the store you're at. Things are sorted in the order you'll find them.
        </li>
        <li>
          <strong>Got it?</strong> Tap the circle next to it (or swipe it). It moves to your cart.
        </li>
        <li>
          <strong>Done shopping:</strong> tap <em>Clear cart</em> at the bottom of the list.
        </li>
        {!isInstalled() && (
          <li>
            <strong>Keep it handy:</strong>{' '}
            {isIos() ? (
              <>
                tap the <em>Share</em> button at the bottom of Safari, then <em>Add to Home Screen</em>.
              </>
            ) : (
              <>
                tap <em>⋮</em> in the browser, then <em>Install app</em>.
              </>
            )}{' '}
            Then open it from your home screen like any app.
          </li>
        )}
      </ol>
      <p className="muted">Anything added by others shows up on your phone right away.</p>
      <button className="btn primary big" onClick={close}>
        Got it
      </button>
    </Sheet>
  )
}
