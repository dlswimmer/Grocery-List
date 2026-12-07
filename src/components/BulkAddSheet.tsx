import { useEffect, useMemo, useState } from 'react'
import { isLink, matchLine, parseLine, splitPasted, type Matched } from '../lib/ingredients'
import type { RecipeResult } from '../lib/server'
import type { Suggestion } from '../lib/suggest'
import { itemKey } from '../lib/text'
import type { Recipe } from '../types'
import { Sheet } from './Sheet'

export type RecipeSave = Pick<Recipe, 'name' | 'url' | 'ingredients'>

/**
 * Paste a list, a recipe's ingredients, or a link to a recipe; review the
 * guesses (matched to what the list already knows, for category and aisle);
 * add them all. Recipes can be saved to use again.
 */
export function BulkAddSheet({
  initialText,
  recipe,
  index,
  onList,
  onAdd,
  onSaveRecipe,
  fetchRecipe,
  onClose,
}: {
  initialText: string
  /** Opened as a recipe: a saved one (with id) or a new one. */
  recipe?: { id?: string; name: string; url?: string }
  index: Suggestion[]
  /** Keys of items already on the list (not yet in the cart). */
  onList: Set<string>
  onAdd: (items: Matched[]) => void
  /** Save the recipe (new, or changes to a saved one). */
  onSaveRecipe?: (r: RecipeSave, id?: string) => void
  /** Read a recipe from a link. Leave out where links can't be read. */
  fetchRecipe?: (url: string) => Promise<RecipeResult>
  onClose: () => void
}) {
  const [text, setText] = useState(initialText)
  const [unticked, setUnticked] = useState<Set<number>>(new Set())
  const [name, setName] = useState(recipe?.name ?? '')
  const [url, setUrl] = useState(recipe?.url ?? '')
  // New recipes are saved by default; a pasted shopping list isn't.
  const [save, setSave] = useState(Boolean(recipe))
  const [editText, setEditText] = useState(!recipe?.id)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // A link was pasted: read the recipe's ingredients from the page.
  const link = isLink(text) ? text.trim() : ''
  useEffect(() => {
    if (!link) return
    if (!fetchRecipe) {
      setError("Links can't be read here. Paste the ingredients instead.")
      return
    }
    let live = true
    setLoading(true)
    setError('')
    fetchRecipe(link).then(
      (r) => {
        if (!live) return
        setText(r.ingredients.join('\n'))
        setUrl(link)
        setName((n) => n || r.name)
        setSave(true)
        setUnticked(new Set())
        setLoading(false)
      },
      (e: Error) => {
        if (!live) return
        setError(e.message.replace(/\s*\[\w+\]$/, '') || "Couldn't read that page. Paste the ingredients instead.")
        setLoading(false)
      },
    )
    return () => {
      live = false
    }
  }, [link, fetchRecipe])

  const rows = useMemo(() => {
    if (isLink(text)) return []
    const seen = new Set<string>()
    return splitPasted(text)
      .map(parseLine)
      .filter((p) => p !== null)
      .map((p) => matchLine(index, p))
      .filter((m) => {
        // Same item twice in a recipe ("butter, divided" and "butter for the pan") → once.
        const k = itemKey(m.name)
        if (seen.has(k)) return false
        seen.add(k)
        return true
      })
  }, [text, index])

  const isOn = (m: Matched) => onList.has(itemKey(m.name))
  const picked = rows.filter((m, i) => !unticked.has(i) && !isOn(m))

  const needsName = Boolean(onSaveRecipe) && !recipe?.id && save && !name.trim()
  const finish = () => {
    onAdd(picked)
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    if (onSaveRecipe && (recipe?.id || save)) {
      onSaveRecipe({ name: name.trim() || recipe?.name || 'Recipe', url, ingredients: lines }, recipe?.id)
    }
    onClose()
  }

  return (
    <Sheet title={recipe ? recipe.name || 'Add a recipe' : 'Add several items'} onClose={onClose}>
      <div className="form">
        {editText ? (
          <label>
            {recipe ? "Paste a link to the recipe, or its ingredients" : "Paste a list, a recipe's ingredients, or a recipe link"}
            <textarea
              id="bulk-text"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setUnticked(new Set())
                setError('')
              }}
              rows={4}
              autoFocus={!text}
              placeholder={recipe ? 'https://…\nor\n2 cups chopped onions\n1 lb chicken breasts' : '2 cups chopped onions\n1 lb chicken breasts\nmilk, eggs, bread'}
            />
          </label>
        ) : (
          <p className="muted small">
            Untick anything you already have at home.{' '}
            <button className="link small" onClick={() => setEditText(true)}>
              Edit ingredients
            </button>
          </p>
        )}
        {loading && <p className="muted">Reading the recipe…</p>}
        {error && <p className="error small">{error}</p>}
        {rows.length > 0 && (
          <ul className="bulk-rows">
            {rows.map((m, i) => {
              const already = isOn(m)
              const checked = !already && !unticked.has(i)
              return (
                <li key={`${i}-${m.name}`}>
                  <label className={`bulk-row ${already ? 'muted' : ''}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={already}
                      onChange={() =>
                        setUnticked((s) => {
                          const next = new Set(s)
                          if (next.has(i)) next.delete(i)
                          else next.add(i)
                          return next
                        })
                      }
                    />
                    <span className="bulk-text">
                      <span>
                        {m.quantity && <span className="qty">{m.quantity}</span>}
                        {m.name}
                      </span>
                      <span className="item-note">
                        {already ? 'Already on the list' : m.category}
                        {m.original.toLowerCase() !== `${m.quantity} ${m.name}`.trim().toLowerCase() &&
                          ` · from "${m.original}"`}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        )}
        {editText && rows.length > 0 && <p className="muted small">Untick anything you already have at home.</p>}
        {onSaveRecipe && !recipe?.id && rows.length > 0 && (
          <div className="recipe-save">
            <label className="bulk-row">
              <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />
              <span>Save to Recipes</span>
            </label>
            {save && (
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Recipe name (e.g. Chicken tacos)"
                aria-label="Recipe name"
              />
            )}
          </div>
        )}
        {url && (
          <p className="muted small">
            From{' '}
            <a href={url} target="_blank" rel="noreferrer">
              {new URL(url).hostname.replace(/^www\./, '')}
            </a>
          </p>
        )}
        <div className="actions">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!picked.length || needsName}
            onClick={finish}
          >
            {needsName ? 'Name the recipe' : `Add ${picked.length} item${picked.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
