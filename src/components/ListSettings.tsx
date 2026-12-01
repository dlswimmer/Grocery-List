import { useState } from 'react'
import { addMember, deleteList, removeMember, updateList } from '../lib/db'
import { normalizeEmail } from '../lib/text'
import type { GroceryList } from '../types'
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
  const [store, setStore] = useState(list.store)
  const [invite, setInvite] = useState('')
  const [error, setError] = useState<string | null>(null)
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
    if (name.trim() !== list.name || store.trim() !== list.store) {
      void run(() => updateList(list.id, { name: name.trim() || list.name, store: store.trim() }))
    }
  }

  const share = async () => {
    const value = normalizeEmail(invite)
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
      setError('Enter the Google email address of the person to share with.')
      return
    }
    await run(() => addMember(list.id, value))
    setInvite('')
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
        <label>
          Store
          <input
            value={store}
            onChange={(e) => setStore(e.target.value)}
            onBlur={saveDetails}
            placeholder="e.g. Costco (aisles are remembered per store)"
          />
        </label>

        <h3>Shared with</h3>
        <ul className="members">
          {list.memberEmails.map((m) => (
            <li key={m}>
              <span>
                {m}
                {m === me && <span className="muted"> (you)</span>}
              </span>
              {isOwner && m !== me && (
                <button className="btn small" onClick={() => run(() => removeMember(list.id, m))}>
                  Remove
                </button>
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
            placeholder="Their Google email"
            aria-label="Email to share with"
            autoCapitalize="off"
          />
          <button className="btn primary" type="submit">
            Share
          </button>
        </form>
        <p className="muted small">
          They'll see this list as soon as they sign in with that Google account.
        </p>
        {error && <p className="error">{error}</p>}

        <div className="actions">
          {isOwner ? (
            <button
              className="btn danger"
              onClick={() => {
                if (confirm(`Delete "${list.name}" for everyone?`)) {
                  void run(() => deleteList(list.id)).then(onClose)
                }
              }}
            >
              Delete list
            </button>
          ) : (
            <button
              className="btn danger"
              onClick={() => {
                if (confirm(`Leave "${list.name}"?`)) void run(() => removeMember(list.id, me)).then(onClose)
              }}
            >
              Leave list
            </button>
          )}
        </div>
      </div>
    </Sheet>
  )
}
