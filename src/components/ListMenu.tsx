import { useState } from 'react'
import { currentEmail, isDemo, signOutUser } from '../lib/session'
import type { GroceryList } from '../types'
import { Sheet } from './Sheet'

export function ListMenu({
  lists,
  currentId,
  onSelect,
  onCreate,
  onClose,
}: {
  lists: GroceryList[]
  currentId: string | null
  onSelect: (id: string) => void
  onCreate: (name: string, store: string) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [store, setStore] = useState('')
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
                {[l.store, l.memberEmails.length > 1 ? `shared with ${l.memberEmails.length - 1}` : '']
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
          onCreate(name, store)
          onClose()
        }}
      >
        <h3>New list</h3>
        <div className="row">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="List name" />
          <input
            value={store}
            onChange={(e) => setStore(e.target.value)}
            placeholder="Store (optional)"
            aria-label="Store"
          />
        </div>
        <button className="btn primary" type="submit" disabled={!name.trim()}>
          Create list
        </button>
      </form>
      <div className="actions">
        <span className="muted small">{isDemo ? 'Demo mode' : `Signed in as ${currentEmail()}`}</span>
        <button className="btn small" onClick={() => void signOutUser()}>
          {isDemo ? 'Reset demo' : 'Sign out'}
        </button>
      </div>
    </Sheet>
  )
}
