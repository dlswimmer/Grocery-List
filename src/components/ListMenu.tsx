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
  onCreate: (name: string) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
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
      <div className="actions">
        <span className="muted small">{isDemo ? 'Demo mode' : `Signed in as ${currentEmail()}`}</span>
        <button className="btn small" onClick={() => void signOutUser()}>
          {isDemo ? 'Reset demo' : 'Sign out'}
        </button>
      </div>
    </Sheet>
  )
}
