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
    <Sheet title="Welcome" onClose={close}>
      <ul className="welcome-tips">
        <li>
          <strong>Add things</strong> by typing, like "2 milk". Suggestions fill in the section and aisle, and it
          learns as you go.
        </li>
        <li>
          <strong>Snap a shelf tag</strong> with 📷 to add an item with its price.
        </li>
        <li>
          <strong>At the store,</strong> tap which store you're at. The list sorts itself by that store's aisles and
          learns the order you walk.
        </li>
        <li>
          <strong>Swipe an item</strong> (or tap its circle) to put it in the cart. Tap it for details.
        </li>
        <li>
          <strong>Share a list</strong> from ⚙︎ so everyone sees changes right away.
        </li>
        {!isInstalled() && (
          <li>
            <strong>Install it:</strong>{' '}
            {isIos() ? 'tap Share, then Add to Home Screen.' : 'open the browser menu and choose Install app.'} It opens
            like an app and can send notifications.
          </li>
        )}
      </ul>
      <button className="btn primary" onClick={close}>
        Got it
      </button>
    </Sheet>
  )
}
