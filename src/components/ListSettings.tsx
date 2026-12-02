import { useState } from 'react'
import { addMember, addStore, deleteList, readTripLog, removeMember, removeStore, updateList } from '../lib/db'
import { formatTripLog } from '../lib/tripLog'
import { normalizeEmail } from '../lib/text'
import { inviteText, shareText } from '../lib/install'
import { count } from '../lib/metrics'
import type { GroceryList } from '../types'
import { ConfirmButton } from './ConfirmButton'
import { KrogerLink } from './KrogerLink'
import { NotificationToggle } from './NotificationToggle'
import { requestInvite, serverAvailable } from '../lib/server'
import { Sheet } from './Sheet'

export function ListSettings({
  list,
  uid,
  email,
  onClose,
}: {
  list: GroceryList
  uid: string
  email: string
  onClose: () => void
}) {
  const [name, setName] = useState(list.name)
  const [newStore, setNewStore] = useState('')
  const [invite, setInvite] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const [notIn, setNotIn] = useState<string | null>(null)
  const isOwner = list.ownerId === uid
  const me = normalizeEmail(email)

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const saveDetails = () => {
    if (name.trim() && name.trim() !== list.name) {
      void run(() => updateList(list.id, { name: name.trim() }))
    }
  }

  const share = async () => {
    const value = normalizeEmail(invite)
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
      setError('Enter the email address of the person to share with.')
      return
    }
    setError(null)
    try {
      await addMember(list.id, value, email)
    } catch {
      setNotIn(value)
      return
    }
    setNotIn(null)
    setInvite('')
    void sendInvite(value)
  }

  /** Send them the app's link, with how to sign in and install it. */
  const sendInvite = async (to: string) => {
    const text = inviteText(list.name, to, window.location.origin)
    const how = await shareText(text)
    if (how !== 'cancelled') count('inviteSent')
    if (how === 'copied') setSent(`Invite copied. Paste it into a text or email to ${to}.`)
    if (how === 'failed') {
      window.location.href = `mailto:${to}?subject=${encodeURIComponent('Our grocery list')}&body=${encodeURIComponent(text)}`
    }
  }

  return (
    <Sheet
      title="List settings"
      onClose={() => {
        saveDetails()
        onClose()
      }}
    >
      <div className="form">
        <label>
          List name
          <input value={name} onChange={(e) => setName(e.target.value)} onBlur={saveDetails} />
        </label>

        <h3>Stores</h3>
        <ul className="members">
          {list.stores.map((s) => (
            <li key={s} className="store-row">
              <span className="store-row-text">
                <span>{s}</span>
                {serverAvailable && <KrogerLink list={list} store={s} />}
              </span>
              <button
                className="btn small"
                onClick={() => run(() => removeStore(list.id, s))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            if (!newStore.trim()) return
            void run(() => addStore(list, newStore))
            setNewStore('')
          }}
        >
          <input
            id="new-store"
            value={newStore}
            onChange={(e) => setNewStore(e.target.value)}
            placeholder="Costco, Walmart, King Soopers…"
            aria-label="Add a store"
          />
          <button className="btn primary" type="submit" disabled={!newStore.trim()}>
            Add
          </button>
        </form>
        <p className="muted small">
          Each phone picks the store it's shopping at. Aisles are remembered separately for each store.
        </p>

        <h3>Shared with</h3>
        <ul className="members">
          {list.memberEmails.map((m) => (
            <li key={m}>
              <span>
                {m}
                {m === me && <span className="muted"> (you)</span>}
              </span>
              {m !== me && (
                <span className="member-actions">
                  <button className="btn small" onClick={() => void sendInvite(m)}>
                    Send invite
                  </button>
                  {isOwner && (
                    <button className="btn small" onClick={() => run(() => removeMember(list.id, m))}>
                      Remove
                    </button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            void share()
          }}
        >
          <input
            type="email"
            value={invite}
            onChange={(e) => setInvite(e.target.value)}
            placeholder="Their email"
            aria-label="Email to share with"
            autoCapitalize="off"
          />
          <button className="btn primary" type="submit">
            Share
          </button>
        </form>
        <p className="muted small">
          They'll see this list as soon as they sign in with that email. Use Send invite to
          text them the link and how to install it.
        </p>
        {sent && <p className="muted small">{sent}</p>}
        {notIn && (
          <div className="notice">
            <p className="small">
              {notIn} isn't using the app yet, and only the app's admin can let new people in.
            </p>
            {serverAvailable && (
              <button
                className="btn small"
                onClick={() =>
                  void requestInvite(notIn).then(
                    () => {
                      setSent(`Asked the admin to invite ${notIn}. Share the list again once they're in.`)
                      setNotIn(null)
                    },
                    (e: Error) => setError(e.message),
                  )
                }
              >
                Ask the admin to invite them
              </button>
            )}
          </div>
        )}
        {error && <p className="error">{error}</p>}

        <h3>Notifications</h3>
        <NotificationToggle />

        <h3>Trip log</h3>
        <p className="muted small">
          Everything done on this list today (checked off, photos read and what they matched, aisles), to look back
          on a trip or send to whoever's helping with the app.
        </p>
        <button
          type="button"
          className="btn"
          onClick={() =>
            void run(async () => {
              const start = new Date()
              start.setHours(0, 0, 0, 0)
              const entries = await readTripLog(list.id, start.getTime())
              if (!entries.length) {
                setSent('Nothing logged on this list today yet.')
                return
              }
              const how = await shareText(`Trip log for ${list.name}, ${start.toDateString()}\n\n${formatTripLog(entries)}`)
              setSent(how === 'copied' ? `Copied ${entries.length} entries. Paste them into a message.` : null)
            })
          }
        >
          Copy today's trip log
        </button>

        <div className="actions">
          {isOwner ? (
            <ConfirmButton
              confirmLabel="Tap again to delete for everyone"
              onConfirm={() => void run(() => deleteList(list.id)).then(onClose)}
            >
              Delete list
            </ConfirmButton>
          ) : (
            <ConfirmButton
              confirmLabel="Tap again to leave"
              onConfirm={() => void run(() => removeMember(list.id, me)).then(onClose)}
            >
              Leave list
            </ConfirmButton>
          )}
        </div>
      </div>
    </Sheet>
  )
}
