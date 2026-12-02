import { useEffect, useState } from 'react'
import { currentEmail, isDemo, signOutUser } from '../lib/session'
import { isAdmin, removeMyClaudeKey, saveMyClaudeKey } from '../lib/db'
import { requestInvite, sendFeedback, serverAvailable } from '../lib/server'
import { APP_VERSION } from '../lib/metrics'
import { isInstalled } from '../lib/install'
import { AdminSheet } from './AdminSheet'
import { normalizeEmail } from '../lib/text'
import type { GroceryList } from '../types'
import { Sheet } from './Sheet'
import { WhatsNewSheet } from './WhatsNew'
import { VERSION } from '../data/changelog'

export function ListMenu({
  lists,
  uid,
  currentId,
  onSelect,
  onCreate,
  onClose,
}: {
  lists: GroceryList[]
  uid: string
  currentId: string | null
  onSelect: (id: string) => void
  onCreate: (name: string) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [key, setKey] = useState('')
  const [feedback, setFeedback] = useState('')
  const [sending, setSending] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const me = currentEmail()
  const [admin, setAdmin] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [newsOpen, setNewsOpen] = useState(false)
  useEffect(() => {
    if (!isDemo && me) void isAdmin(me).then(setAdmin)
  }, [me])

  const invite = async () => {
    const who = normalizeEmail(inviteEmail)
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(who)) {
      setNote('Enter their email address.')
      return
    }
    try {
      const { status } = await requestInvite(who)
      setInviteEmail('')
      setNote(
        status === 'already-in'
          ? `${who} is already in the app. Share a list with them from its settings.`
          : status === 'already-requested'
            ? `${who} has already been asked for.`
            : `Asked. You'll be able to share lists with ${who} once the admin approves.`,
      )
    } catch (e) {
      setNote((e as Error).message)
    }
  }

  const saveKey = async () => {
    if (!/^sk-ant-\S{10,}$/.test(key.trim())) {
      setNote("That doesn't look like a Claude API key (they start with sk-ant-).")
      return
    }
    try {
      await saveMyClaudeKey(uid, key)
      setKey('')
      setNote('Saved. Photos on your lists now use your key.')
    } catch (e) {
      setNote((e as Error).message)
    }
  }

  const suggest = async () => {
    if (!feedback.trim()) return
    setSending(true)
    try {
      await sendFeedback(feedback, APP_VERSION, isInstalled())
      setFeedback('')
      setNote(admin ? 'Saved with the other suggestions.' : 'Thanks! Sent to the app admin.')
    } catch (e) {
      setNote((e as Error).message)
    } finally {
      setSending(false)
    }
  }

  if (newsOpen) return <WhatsNewSheet onClose={() => setNewsOpen(false)} />
  if (adminOpen) return <AdminSheet onClose={() => setAdminOpen(false)} />

  return (
    <Sheet title="Your lists" onClose={onClose}>
      <ul className="list-choices">
        {lists.map((l) => (
          <li key={l.id}>
            <button
              className={`list-choice ${l.id === currentId ? 'active' : ''}`}
              onClick={() => {
                onSelect(l.id)
                onClose()
              }}
            >
              <span>{l.name}</span>
              <span className="muted small">
                {[l.stores.join(', '), l.memberEmails.length > 1 ? `shared with ${l.memberEmails.length - 1}` : '']
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          onCreate(name)
          onClose()
        }}
      >
        <h3>New list</h3>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="List name" />
        <button className="btn primary" type="submit" disabled={!name.trim()}>
          Create list
        </button>
      </form>
      {admin && (
        <div className="form">
          <h3>Admin</h3>
          <button className="btn" type="button" onClick={() => setAdminOpen(true)}>
            People, invites and usage
          </button>
        </div>
      )}
      {!isDemo && serverAvailable && (
        <details className="more-options">
          <summary>Suggestions or problems?</summary>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              void suggest()
            }}
          >
            <p className="muted small">Tell us what's confusing, broken, or missing. It goes to the app's admin.</p>
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="e.g. I wish I could…"
              aria-label="Your suggestion"
            />
            <button className="btn primary" type="submit" disabled={!feedback.trim() || sending}>
              {sending ? 'Sending…' : 'Send'}
            </button>
          </form>
        </details>
      )}
      {!isDemo && serverAvailable && (
        <details className="more-options">
          <summary>More options</summary>
          {!admin && (
            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault()
                void invite()
              }}
            >
              <h3>Ask to invite someone</h3>
              <p className="muted small">
                The app's admin approves new people. Once they're in, you can share lists with them.
              </p>
              <div className="row">
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="Their email"
                  aria-label="Email to invite"
                  autoCapitalize="off"
                />
                <button className="btn primary" type="submit">
                  Ask
                </button>
              </div>
            </form>
          )}
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              void saveKey()
            }}
          >
            <h3>Photo reading</h3>
            <p className="muted small">
              📷 reads shelf tags with a Claude API key. Yours covers you and everyone on lists you own. Each photo
              costs about 1 to 3 cents, billed to the key's account. Only the server can read the key once it's saved.
            </p>
            <details className="key-help">
              <summary>How to get a key (about 5 minutes)</summary>
              <ol className="muted small">
                <li>
                  Go to{' '}
                  <a href="https://platform.claude.com" target="_blank" rel="noreferrer">
                    platform.claude.com
                  </a>{' '}
                  and sign up. This is separate from a Claude.ai chat subscription.
                </li>
                <li>
                  Open <strong>Billing</strong> and buy a small amount of credit. $5 covers a few hundred photos.
                </li>
                <li>
                  Open <strong>Limits</strong> and set a monthly spend limit, such as $5, so it can never cost more.
                  Turn off auto-reload if it's on.
                </li>
                <li>
                  Open <strong>API keys</strong>, tap <strong>Create key</strong>, name it "Groceries", and copy it. It
                  starts with sk-ant- and is shown only once.
                </li>
                <li>Paste it in the box below and tap Save.</li>
              </ol>
            </details>
            <div className="row">
              <input
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="sk-ant-…"
                aria-label="Your Claude API key"
                autoComplete="off"
              />
              <button className="btn" type="submit" disabled={!key.trim()}>
                Save
              </button>
            </div>
            <button
              type="button"
              className="btn small"
              onClick={() =>
                void removeMyClaudeKey(uid).then(
                  () => setNote('Your key is removed.'),
                  (e: Error) => setNote(e.message),
                )
              }
            >
              Remove my key
            </button>
          </form>
        </details>
      )}
      {note && <p className="muted small">{note}</p>}
      <div className="actions">
        <span className="muted small">
          {isDemo ? 'Demo mode' : `Signed in as ${currentEmail()}`}
          <br />
          Version {VERSION} ·{' '}
          <button type="button" className="link small" onClick={() => setNewsOpen(true)}>
            What's new
          </button>
        </span>
        <button className="btn small" onClick={() => void signOutUser()}>
          {isDemo ? 'Reset demo' : 'Sign out'}
        </button>
      </div>
    </Sheet>
  )
}
