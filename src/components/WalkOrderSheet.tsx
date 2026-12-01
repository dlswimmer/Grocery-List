import { useState } from 'react'
import { CATEGORIES } from '../data/categories'
import { Sheet } from './Sheet'

/** Put a store's sections in the order you walk them. */
export function WalkOrderSheet({
  store,
  order,
  learned = [],
  onSave,
  onUseLearned,
  onClose,
}: {
  store: string
  /** Current saved order, or empty for the default. */
  order: string[]
  /** Sections in the order learned from your check-offs, earliest first. */
  learned?: string[]
  onSave: (order: string[]) => void
  /** Drop the hand-set order so the learned one is used. Only when a hand-set order exists. */
  onUseLearned?: () => void
  onClose: () => void
}) {
  const initial = [...order.filter((c) => (CATEGORIES as readonly string[]).includes(c)), ...CATEGORIES.filter((c) => !order.includes(c))]
  const [list, setList] = useState<string[]>(initial)

  const move = (i: number, by: number) => {
    const j = i + by
    if (j < 0 || j >= list.length) return
    const next = list.slice()
    ;[next[i], next[j]] = [next[j], next[i]]
    setList(next)
  }

  return (
    <Sheet title={`How you walk ${store}`} onClose={onClose}>
      <p className="muted small">
        Move sections into the order you reach them. Items without an aisle number follow this order at {store}.
      </p>
      {learned.length >= 2 && (
        <p className="muted small">
          Learned from your trips: {learned.join(' → ')}
          {onUseLearned ? '. Your hand-set order is used instead.' : '. This is used until you save your own order.'}
        </p>
      )}
      <ol className="walk-list">
        {list.map((c, i) => (
          <li key={c}>
            <span className="walk-n">{i + 1}</span>
            <span className="walk-name">{c}</span>
            <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${c} earlier`}>
              ↑
            </button>
            <button
              className="icon-btn"
              onClick={() => move(i, 1)}
              disabled={i === list.length - 1}
              aria-label={`Move ${c} later`}
            >
              ↓
            </button>
          </li>
        ))}
      </ol>
      <div className="actions">
        <button className="btn" onClick={() => setList([...CATEGORIES])}>
          Reset
        </button>
        {onUseLearned && (
          <button
            className="btn"
            onClick={() => {
              onUseLearned()
              onClose()
            }}
          >
            Use learned order
          </button>
        )}
        <button
          className="btn primary"
          onClick={() => {
            onSave(list)
            onClose()
          }}
        >
          Save order
        </button>
      </div>
    </Sheet>
  )
}
