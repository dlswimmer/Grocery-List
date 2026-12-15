import type { LearnedItem } from '../types'

/** Usuals, Recipes and Pantry buttons, then one-tap chips for things this household buys often that aren't on the list. */
export function Usuals({
  items,
  onAdd,
  onRecipes,
  onPantry,
  onAll,
  soon = 0,
}: {
  items: (LearnedItem & { due?: boolean })[]
  onAdd: (item: LearnedItem) => void
  /** Open saved recipes. */
  onRecipes: () => void
  /** Open the pantry. */
  onPantry: () => void
  /** Open the full Usuals sheet. */
  onAll: () => void
  /** How many pantry things to use soon. */
  soon?: number
}) {
  return (
    <div className="usuals">
      <div className="usuals-buttons">
        <button className="chip add" onClick={onAll}>
          ⭐ Usuals
        </button>
        <button className="chip add" onClick={onRecipes}>
          🍳 Recipes
        </button>
        <button className="chip add" onClick={onPantry} aria-label={soon ? `Pantry, ${soon} to use soon` : 'Pantry'}>
          🏠 Pantry{soon > 0 && <span className="soon-count">{soon}</span>}
        </button>
      </div>
      {items.length > 0 && (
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
      )}
    </div>
  )
}
