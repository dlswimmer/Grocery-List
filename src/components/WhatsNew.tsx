import { useState } from 'react'
import { CHANGELOG, newer, VERSION } from '../data/changelog'
import { Sheet } from './Sheet'

const LAST_SEEN = 'versionSeen'

const read = () => {
  try {
    return localStorage.getItem(LAST_SEEN)
  } catch {
    return VERSION
  }
}
const markSeen = () => {
  try {
    localStorage.setItem(LAST_SEEN, VERSION)
  } catch {
    /* private mode */
  }
}

const date = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

/** Every version's notes, newest first. `since` highlights what's new on this phone. */
export function WhatsNewSheet({ since, onClose }: { since?: string | null; onClose: () => void }) {
  return (
    <Sheet title="What's new" onClose={onClose}>
      <div className="whats-new">
        {CHANGELOG.map((r) => (
          <section key={r.version} className={since && newer(r.version, since) ? 'fresh' : ''}>
            <h3>
              Version {r.version} <span className="muted small">{date(r.date)}</span>
            </h3>
            <ul>
              {r.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  )
}

/**
 * After the app updates on this phone, a small banner says so once. A phone
 * using the app for the first time just remembers the version.
 */
export function UpdateBanner() {
  const [since] = useState(read)
  const [state, setState] = useState<'banner' | 'sheet' | 'gone'>(() => {
    if (since && newer(VERSION, since)) return 'banner'
    markSeen()
    return 'gone'
  })
  if (state === 'gone') return null
  const close = () => {
    markSeen()
    setState('gone')
  }
  if (state === 'sheet') return <WhatsNewSheet since={since} onClose={close} />
  return (
    <div className="update-banner" role="status">
      <button className="link" onClick={() => setState('sheet')}>
        Updated to version {VERSION}. See what's new
      </button>
      <button className="btn small" aria-label="Dismiss" onClick={close}>
        ✕
      </button>
    </div>
  )
}
