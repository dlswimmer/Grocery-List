import type { LearnedItem } from '../types'

/** One-tap chips for things this household buys often that aren't on the list. */
export function Usuals({
  items,
  onAdd,
}: {
  items: (LearnedItem & { due?: boolean })[]
  onAdd: (item: LearnedItem) => void
}) {
  if (!items.length) return null
  return (
    <div className="usuals">
      <span className="usuals-label">Usuals</span>
      <div className="usuals-row">
        {items.map((u) => (
          <button
            key={u.key}
            className={`chip usual ${u.due ? 'due' : ''}`}
            onClick={() => onAdd(u)}
            aria-label={`Add ${u.name}${u.due ? ' (about due)' : ''}`}
            title={u.due ? 'You usually buy this about now' : undefined}
          >
            + {u.name}
            {u.due && <span className="due-dot" aria-hidden />}
          </button>
        ))}
      </div>
    </div>
  )
}
