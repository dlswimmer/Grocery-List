import { useMemo, useRef, useState } from 'react'
import { guessCategory, suggest, type Suggestion } from '../lib/suggest'
import { count } from '../lib/metrics'
import { parseSpoken } from '../lib/voice'
import { speechSupported, useSpeech } from '../hooks/useSpeech'
import { isLink } from '../lib/ingredients'
import { itemKey, parseEntry } from '../lib/text'
import type { Item } from '../types'

export interface NewItem {
  name: string
  category: string
  aisle: string
  store: string
  price?: number | null
  quantity: string
  note?: string
  /** UPC or store item number, from a photo. */
  barcode?: string
}

export function AddItemBar({
  index,
  items,
  onAdd,
  onBulk,
  onSeveral,
  onMessage,
  onPhoto,
  reading = false,
}: {
  index: Suggestion[]
  items: Item[]
  onAdd: (item: NewItem, how?: 'suggested' | 'typed') => void
  /** Open the several-items sheet, optionally with pasted text. */
  onBulk: (text: string) => void
  /** Add several things said or typed at once ("milk, eggs and bread"). */
  onSeveral: (text: string, how: 'voice' | 'typed') => void
  /** Show a short message (voice errors). */
  onMessage: (text: string) => void
  /** Add from a photo of a shelf tag or product. Leave out where photos can't be read. */
  onPhoto?: (photo: File) => void
  /** A photo is being read. */
  reading?: boolean
}) {
  const [text, setText] = useState('')
  const [focused, setFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const photoRef = useRef<HTMLInputElement>(null)
  const { quantity, name } = parseEntry(text)

  const onList = useMemo(
    () => new Set(items.filter((i) => !i.checked).map((i) => itemKey(i.name))),
    [items],
  )
  const results = useMemo(() => suggest(index, name, 6), [index, name])

  const add = (s: Omit<NewItem, 'quantity'>, how: 'addSuggested' | 'addTyped') => {
    count(how)
    onAdd({ ...s, quantity }, how === 'addSuggested' ? 'suggested' : 'typed')
    setText('')
    inputRef.current?.focus()
  }

  const speech = useSpeech((said) => onSeveral(said, 'voice'), onMessage)

  const submit = () => {
    if (!name) return
    if (isLink(text)) {
      // A recipe link: read its ingredients instead of adding the link as an item.
      onBulk(text.trim())
      setText('')
      return
    }
    // "milk, eggs and bread" (or the keyboard's mic): add each, but only when
    // every piece is something known, so "salt and vinegar chips" stays one item.
    if (/,|\band\b/i.test(text)) {
      const known = new Set(index.map((s) => itemKey(s.name)))
      const pieces = parseSpoken(text, index.map((s) => s.name))
      if (pieces.length > 1 && pieces.every((p) => known.has(itemKey(p.name)))) {
        onSeveral(text, 'typed')
        setText('')
        inputRef.current?.focus()
        return
      }
    }
    const exact = results.find((r) => itemKey(r.name) === itemKey(name))
    if (exact) add(exact, 'addTyped')
    else add({ name, category: guessCategory(index, name), aisle: '', store: '', price: null }, 'addTyped')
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
          value={speech.listening ? speech.heard : text}
          readOnly={speech.listening}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text')
            // More than one item pasted: open the review sheet instead of one long name.
            if (isLink(pasted) || /\n/.test(pasted.trim()) || pasted.split(/[,;]/).length > 2) {
              e.preventDefault()
              onBulk(pasted)
            }
          }}
          placeholder={speech.listening ? 'Listening… say "milk, eggs and bread"' : 'Add an item (e.g. 2 milk)'}
          aria-label="Add an item"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="sentences"
          enterKeyHint="done"
        />
        {speechSupported && (!name || speech.listening) && (
          <button
            className={`btn ${speech.listening ? 'listening' : ''}`}
            type="button"
            onClick={() => (speech.listening ? speech.stop() : speech.start())}
            aria-label={speech.listening ? 'Stop listening' : 'Add by voice'}
            title='Say what you need, like "milk, eggs and bread"'
          >
            {speech.listening ? '■' : '🎤'}
          </button>
        )}
        {onPhoto && !name && !speech.listening && (
          <>
            <button
              className="btn"
              type="button"
              onClick={() => photoRef.current?.click()}
              disabled={reading}
              aria-label="Add from a photo of the shelf tag"
              title="Snap a shelf tag or product"
            >
              {reading ? 'Reading…' : '📷'}
            </button>
            <input
              ref={photoRef}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) onPhoto(file)
              }}
            />
          </>
        )}
        {name && !speech.listening && (
          <button className="btn primary" type="submit" aria-label="Add">
            Add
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
                  onClick={() => add(s, 'addSuggested')}
                >
                  <span className="s-name">
                    {quantity && <span className="qty">{quantity}</span>}
                    {s.name}
                    {s.custom && (
                      <span className="tag custom" title="Added by someone on this list, not from the app's built-in list">
                        yours
                      </span>
                    )}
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
