import { useMemo, useState } from 'react'
import { matchLine, parseLine, splitPasted, type Matched } from '../lib/ingredients'
import type { Suggestion } from '../lib/suggest'
import { itemKey } from '../lib/text'
import { Sheet } from './Sheet'

/** Paste a recipe's ingredients or a list, review the guesses, add them all. */
export function BulkAddSheet({
  initialText,
  index,
  onList,
  onAdd,
  onClose,
}: {
  initialText: string
  index: Suggestion[]
  /** Keys of items already on the list (not yet in the cart). */
  onList: Set<string>
  onAdd: (items: Matched[]) => void
  onClose: () => void
}) {
  const [text, setText] = useState(initialText)
  const [unticked, setUnticked] = useState<Set<number>>(new Set())

  const rows = useMemo(() => {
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

  return (
    <Sheet title="Add several items" onClose={onClose}>
      <div className="form">
        <label>
          Paste a list or a recipe's ingredients
          <textarea
            id="bulk-text"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setUnticked(new Set())
            }}
            rows={4}
            placeholder={'2 cups chopped onions\n1 lb chicken breasts\nmilk, eggs, bread'}
          />
        </label>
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
        <p className="muted small">Untick anything you already have at home.</p>
        <div className="actions">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!picked.length}
            onClick={() => {
              onAdd(picked)
              onClose()
            }}
          >
            Add {picked.length} item{picked.length === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
