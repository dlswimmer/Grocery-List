import { useMemo, useState } from 'react'
import { daysAgo, everyText } from '../lib/history'
import { formatPrice } from '../lib/price'
import { filterUsuals, type UsualRow } from '../lib/usuals'
import { Sheet } from './Sheet'

/** Everything you usually buy, with when you last got it. Tap to add; nothing is added on its own. */
export function UsualsSheet({
  rows,
  store,
  onAdd,
  onClose,
}: {
  rows: UsualRow[]
  store: string
  onAdd: (row: UsualRow) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => filterUsuals(rows, query), [rows, query])
  const due = shown.filter((r) => r.due)
  const rest = shown.filter((r) => !r.due)
  const added = rows.filter((r) => r.onList).length

  const row = (r: UsualRow) => {
    const when = [
      r.everyDays ? `About ${everyText(r.everyDays)}` : `Added ${r.count} time${r.count === 1 ? '' : 's'}`,
      r.lastDays !== null ? `last bought ${daysAgo(r.lastDays)}` : '',
    ]
      .filter(Boolean)
      .join(' · ')
    const where = [r.item.category, r.aisle && `Aisle ${r.aisle}`, !store && r.item.store].filter(Boolean).join(' · ')
    return (
      <li key={r.key} className={r.onList ? 'usual-row on-list' : 'usual-row'}>
        <button
          className="usual-pick"
          onClick={() => !r.onList && onAdd(r)}
          disabled={r.onList}
          aria-label={r.onList ? `${r.item.name} is on the list` : `Add ${r.item.name}`}
        >
          <span className="usual-check" aria-hidden>
            {r.onList ? '✓' : '+'}
          </span>
          <span className="history-text">
            <span className="usual-name">
              {r.item.name}
              {r.atHome && <span className="tag">at home</span>}
            </span>
            <span className="item-note">{when}</span>
            {where && <span className="item-note">{where}</span>}
          </span>
          {r.price !== null && <span className="s-meta">{formatPrice(r.price)}</span>}
        </button>
      </li>
    )
  }

  return (
    <Sheet title="Usuals" onClose={onClose}>
      {rows.length === 0 ? (
        <p className="muted small">
          Things you add more than once show up here, so you can put them back on the list in one tap.
        </p>
      ) : (
        <>
          {rows.length > 8 && (
            <input
              className="usual-search"
              type="search"
              placeholder="Find a usual"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Find a usual"
            />
          )}
          <p className="muted small">
            Tap to add{store ? ` (showing what you get at ${store})` : ''}.{' '}
            {added > 0 && `${added} already on the list.`}
          </p>
          {due.length > 0 && (
            <>
              <h3 className="usual-head">About due</h3>
              <ul className="history">{due.map(row)}</ul>
            </>
          )}
          {rest.length > 0 && (
            <>
              {due.length > 0 && <h3 className="usual-head">Other usuals</h3>}
              <ul className="history">{rest.map(row)}</ul>
            </>
          )}
          {shown.length === 0 && <p className="muted small">Nothing matches “{query}”.</p>}
        </>
      )}
    </Sheet>
  )
}
