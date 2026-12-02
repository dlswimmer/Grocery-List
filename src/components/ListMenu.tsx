import { useEffect, useState } from 'react'
import { currentEmail, isDemo, signOutUser } from '../lib/session'
import { isAdmin, removeMyClaudeKey, saveMyClaudeKey } from '../lib/db'
import { requestInvite, serverAvailable } from '../lib/server'
import { AdminSheet } from './AdminSheet'
import { normalizeEmail } from '../lib/text'
import type { GroceryList } from '../types'
import { Sheet } from './Sheet'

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
  const [note, setNote] = useState<string | null>(null)
  const me = currentEmail()
  const [admin, setAdmin] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  useEffect(() => {
    if (!isDemo && me) void isAdmin(me).then(setAdmin)
  }, [me])

  const invite = async () => {
    const who = normalizeEmail(inviteEmail)
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(who)) {
      setNote('Enter their Google email address.')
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
                  placeholder="Their Google email"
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
              📷 reads shelf tags with a Claude API key. Yours covers you and everyone on lists you own. Get one from{' '}
              <a href="https://platform.claude.com" target="_blank" rel="noreferrer">
                the Claude Console
              </a>
              . Only the server can read it once saved.
            </p>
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
        <span className="muted small">{isDemo ? 'Demo mode' : `Signed in as ${currentEmail()}`}</span>
        <button className="btn small" onClick={() => void signOutUser()}>
          {isDemo ? 'Reset demo' : 'Sign out'}
        </button>
      </div>
    </Sheet>
  )
}
