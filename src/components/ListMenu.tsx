import { useEffect, useState } from 'react'
import { currentEmail, isDemo, signOutUser } from '../lib/session'
import { inviteToApp, isAdmin, removeMyClaudeKey, saveMyClaudeKey } from '../lib/db'
import { appInviteText, shareText } from '../lib/install'
import { serverAvailable } from '../lib/server'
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
  useEffect(() => {
    if (!isDemo && me) void isAdmin(me).then(setAdmin)
  }, [me])

  const invite = async () => {
    const who = normalizeEmail(inviteEmail)
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(who)) {
      setNote('Enter their Google email address.')
      return
    }
    await inviteToApp(who, me)
    setInviteEmail('')
    const how = await shareText(appInviteText(who, window.location.origin))
    setNote(
      how === 'copied'
        ? `${who} can sign in now. The invite text is copied; paste it into a text or email.`
        : `${who} can sign in now and start their own lists.`,
    )
  }

  const saveKey = async () => {
    if (!/^sk-ant-\S{10,}$/.test(key.trim())) {
      setNote('That doesn\'t look like a Claude API key (they start with sk-ant-).')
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
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            void invite()
          }}
        >
          <h3>Invite someone to the app</h3>
          <p className="muted small">They can start their own lists. To share one of yours, use its settings instead.</p>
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
              Invite
            </button>
          </div>
        </form>
      )}
      {!isDemo && serverAvailable && (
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
