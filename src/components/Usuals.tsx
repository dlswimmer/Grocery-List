import type { LearnedItem } from '../types'

/** One-tap chips for things this household buys often that aren't on the list, then "See all". */
export function Usuals({
  items,
  onAdd,
  onAll,
}: {
  items: (LearnedItem & { due?: boolean })[]
  onAdd: (item: LearnedItem) => void
  /** Open the full Usuals sheet. */
  onAll: () => void
}) {
  if (!items.length) return null
  return (
    <div className="usuals">
        <div className="usuals-row" aria-label="Quick add usuals">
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
          <button className="chip usual more" onClick={onAll}>
            See all ›
          </button>
        </div>
    </div>
  )
}
