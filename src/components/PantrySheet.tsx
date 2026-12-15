import { useState } from 'react'
import type { PantryNew } from '../lib/db'
import { byExpiry, dayFromNow, expiryText, justBought, pantryRow, shelfLife, urgency } from '../lib/pantry'
import type { Suggestion } from '../lib/suggest'
import { guessCategory } from '../lib/suggest'
import { itemKey, parseEntry } from '../lib/text'
import type { LearnedItem, PantryItem } from '../types'
import { Sheet } from './Sheet'

/**
 * What's at home and when it goes bad. Things just checked off can be put
 * away in a tap; the dates are guesses that can be changed.
 */
export function PantrySheet({
  pantry,
  learned,
  index,
  onList,
  skipped,
  onPutAway,
  onSkip,
  onChange,
  onUsedUp,
  onAddToList,
  onClose,
}: {
  pantry: PantryItem[]
  learned: LearnedItem[]
  index: Suggestion[]
  /** Keys of things on the shopping list (not in the cart). */
  onList: Set<string>
  /** Just-bought items you said not to put away: key → when. */
  skipped: Record<string, number>
  onPutAway: (rows: PantryNew[]) => void
  onSkip: (names: string[]) => void
  onChange: (p: PantryItem, changes: Partial<PantryNew>) => void
  onUsedUp: (p: PantryItem) => void
  onAddToList: (name: string, category: string) => void
  onClose: () => void
}) {
  const [text, setText] = useState('')
  // The use-by date typed in; null = still the guess for what's typed.
  const [date, setDate] = useState<string | null>(null)
  const [usedUp, setUsedUp] = useState<PantryItem | null>(null)
  const now = Date.now()

  const entry = parseEntry(text)
  const known = index.find((s) => itemKey(s.name) === itemKey(entry.name))
  const name = known?.name ?? entry.name.trim()
  const category = known?.category ?? (name ? guessCategory(index, name) : '')
  const guess = name ? dayFromNow(shelfLife(name, category)) : ''
  const expires = date ?? guess

  const bought = justBought(learned, pantry, skipped, now)
  const rows = byExpiry(pantry, now)

  const putAway = () => {
    if (!name) return
    onPutAway([{ name, category, quantity: entry.quantity, expires }])
    setText('')
    setDate(null)
  }

  return (
    <Sheet title="Pantry" onClose={onClose}>
      {usedUp && (
        <p className="pantry-done" role="status">
          <span>Used up {usedUp.name}.</span>
          {onList.has(itemKey(usedUp.name)) ? (
            <span className="muted small">It's on the list.</span>
          ) : (
            <button
              className="btn small primary"
              onClick={() => {
                onAddToList(usedUp.name, usedUp.category)
                setUsedUp(null)
              }}
            >
              + Add to list
            </button>
          )}
        </p>
      )}

      <form
        className="pantry-add"
        onSubmit={(e) => {
          e.preventDefault()
          putAway()
        }}
      >
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setDate(null)
          }}
          placeholder="What's at home? (e.g. milk)"
          aria-label="Item"
          list="pantry-names"
          enterKeyHint="done"
        />
        <datalist id="pantry-names">
          {index.slice(0, 300).map((s) => (
            <option key={s.name} value={s.name} />
          ))}
        </datalist>
        <div className="row">
          <label className="pantry-date">
            <span className="muted small">Use by</span>
            <input type="date" value={expires} onChange={(e) => setDate(e.target.value)} aria-label="Use by" />
          </label>
          <button type="submit" className="btn primary" disabled={!name}>
            Put away
          </button>
        </div>
        {name && !expires && <p className="muted small">No date: it keeps. Pick one if it goes bad.</p>}
      </form>

      {bought.length > 0 && (
        <section className="pantry-bought" aria-label="Just bought">
          <div className="pantry-bought-head">
            <strong>Just bought</strong>
            <button
              className="link small"
              onClick={() => onPutAway(bought.map((l) => pantryRow(l.name, l.category)))}
            >
              Put all away
            </button>
            <button className="link small" onClick={() => onSkip(bought.map((l) => l.name))}>
              Skip all
            </button>
          </div>
          <ul className="history">
            {bought.slice(0, 15).map((l) => {
              const r = pantryRow(l.name, l.category)
              return (
                <li key={l.key}>
                  <span className="history-text">
                    <span>{l.name}</span>
                    <span className="item-note">{r.expires ? expiryText(r.expires, now) : 'Keeps (no date)'}</span>
                  </span>
                  <button className="btn small primary" onClick={() => onPutAway([r])} aria-label={`Put away ${l.name}`}>
                    Put away
                  </button>
                  <button className="icon-btn small" onClick={() => onSkip([l.name])} aria-label={`Skip ${l.name}`} title="Skip">
                    ✕
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {rows.length === 0 ? (
        <p className="muted small">
          Keep track of what's at home and when it goes bad. Things about to expire show up on the list, and suggestions
          skip what you already have.
        </p>
      ) : (
        <ul className="history pantry-list">
          {rows.map((p) => (
            <li key={p.id}>
              <span className="history-text">
                <span>
                  {p.quantity && <span className="qty">{p.quantity} </span>}
                  {p.name}
                </span>
                <span className={`item-note expiry ${urgency(p.expires, now)}`}>
                  {p.expires ? expiryText(p.expires, now) : 'No date'}
                </span>
              </span>
              <input
                type="date"
                className="pantry-row-date"
                value={p.expires}
                onChange={(e) => onChange(p, { expires: e.target.value })}
                aria-label={`Use-by date for ${p.name}`}
              />
              <button
                className="btn small"
                onClick={() => {
                  onUsedUp(p)
                  setUsedUp(p)
                }}
                aria-label={`Used up ${p.name}`}
              >
                Used up
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
