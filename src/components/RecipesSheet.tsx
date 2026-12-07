import { daysAgo } from '../lib/history'
import type { Recipe } from '../types'
import { ConfirmButton } from './ConfirmButton'
import { Sheet } from './Sheet'

const DAY = 24 * 60 * 60 * 1000

/** Saved recipes: tap one to put its ingredients on the list. */
export function RecipesSheet({
  recipes,
  onPick,
  onNew,
  onDelete,
  onClose,
}: {
  recipes: Recipe[]
  onPick: (r: Recipe) => void
  onNew: () => void
  onDelete: (r: Recipe) => void
  onClose: () => void
}) {
  const now = Date.now()
  return (
    <Sheet title="Recipes" onClose={onClose}>
      <button className="btn primary wide" onClick={onNew}>
        + Add a recipe
      </button>
      {recipes.length === 0 ? (
        <p className="muted small">
          Paste a link to a recipe (or its ingredients) and they go on the list, sorted into the right aisles. Saved
          recipes show up here so you can add them again in one tap.
        </p>
      ) : (
        <>
          <p className="muted small">Tap a recipe to add its ingredients. You can untick what you already have.</p>
          <ul className="history">
            {recipes.map((r) => (
              <li key={r.id}>
                <button className="history-text recipe-pick" onClick={() => onPick(r)}>
                  <span>{r.name}</span>
                  <span className="item-note">
                    {r.ingredients.length} ingredient{r.ingredients.length === 1 ? '' : 's'}
                    {r.usedAt ? ` · last added ${daysAgo(Math.floor((now - r.usedAt) / DAY))}` : ''}
                  </span>
                </button>
                <ConfirmButton className="btn small" confirmLabel="Delete?" onConfirm={() => onDelete(r)}>
                  🗑
                </ConfirmButton>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  )
}
