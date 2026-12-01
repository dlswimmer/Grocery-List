import { useMemo, useRef, useState } from 'react'
import { guessCategory, suggest, type Suggestion } from '../lib/suggest'
import { itemKey, parseEntry } from '../lib/text'
import type { Item } from '../types'

export interface NewItem {
  name: string
  category: string
  aisle: string
  store: string
  price?: number | null
  quantity: string
}

export function AddItemBar({
  index,
  items,
  onAdd,
  onBulk,
}: {
  index: Suggestion[]
  items: Item[]
  onAdd: (item: NewItem) => void
  /** Open the several-items sheet, optionally with pasted text. */
  onBulk: (text: string) => void
}) {
  const [text, setText] = useState('')
  const [focused, setFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const { quantity, name } = parseEntry(text)

  const onList = useMemo(
    () => new Set(items.filter((i) => !i.checked).map((i) => itemKey(i.name))),
    [items],
  )
  const results = useMemo(() => suggest(index, name, 6), [index, name])

  const add = (s: Omit<NewItem, 'quantity'>) => {
    onAdd({ ...s, quantity })
    setText('')
    inputRef.current?.focus()
  }

  const submit = () => {
    if (!name) return
    const exact = results.find((r) => itemKey(r.name) === itemKey(name))
    if (exact) add(exact)
    else add({ name, category: guessCategory(index, name), aisle: '', store: '', price: null })
  }

  const showResults = focused && results.length > 0

  return (
    <div className="add-bar">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text')
            // More than one item pasted: open the review sheet instead of one long name.
            if (/\n/.test(pasted.trim()) || pasted.split(/[,;]/).length > 2) {
              e.preventDefault()
              onBulk(pasted)
            }
          }}
          placeholder="Add an item (e.g. 2 milk)"
          aria-label="Add an item"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="sentences"
          enterKeyHint="done"
        />
        {name ? (
          <button className="btn primary" type="submit" aria-label="Add">
            Add
          </button>
        ) : (
          <button className="btn" type="button" onClick={() => onBulk('')} aria-label="Add several items">
            Paste list
          </button>
        )}
      </form>
      {showResults && (
        <ul className="suggestions" role="listbox">
          {results.map((s) => {
            const already = onList.has(itemKey(s.name))
            return (
              <li key={s.name}>
                <button
                  type="button"
                  className="suggestion"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => add(s)}
                >
                  <span className="s-name">
                    {quantity && <span className="qty">{quantity}</span>}
                    {s.name}
                    {already && <span className="tag">on list</span>}
                  </span>
                  <span className="s-meta">
                    {[s.category, s.aisle && `Aisle ${s.aisle}`, s.store && `${s.store} only`]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
