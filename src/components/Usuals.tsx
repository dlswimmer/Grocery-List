import type { LearnedItem } from '../types'

/** One-tap chips for things this household buys often that aren't on the list. */
export function Usuals({ items, onAdd }: { items: LearnedItem[]; onAdd: (item: LearnedItem) => void }) {
  if (!items.length) return null
  return (
    <div className="usuals">
      <span className="usuals-label">Usuals</span>
      <div className="usuals-row">
        {items.map((u) => (
          <button key={u.key} className="chip usual" onClick={() => onAdd(u)} aria-label={`Add ${u.name}`}>
            + {u.name}
          </button>
        ))}
      </div>
    </div>
  )
}
