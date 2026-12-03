import { useState } from 'react'
import { daysAgo, rhythm } from '../lib/history'
import { itemKey } from '../lib/text'
import type { LearnedItem } from '../types'
import { Sheet } from './Sheet'

type Order = 'recent' | 'most'

function savedOrder(): Order {
  try {
    return localStorage.getItem('historyOrder') === 'most' ? 'most' : 'recent'
  } catch {
    return 'recent'
  }
}

/** What you've bought, newest first or most bought first, with how often you buy it. */
export function HistorySheet({
  learned,
  onList,
  onAdd,
  onClose,
}: {
  learned: LearnedItem[]
  /** Keys of items already on the list (not in the cart). */
  onList: Set<string>
  onAdd: (item: LearnedItem) => void
  onClose: () => void
}) {
  const [order, setOrder] = useState<Order>(savedOrder)
  const pick = (o: Order) => {
    setOrder(o)
    try {
      localStorage.setItem('historyOrder', o)
    } catch {
      /* private mode */
    }
  }
  const now = Date.now()
  const rows = learned
    .filter((l) => l.boughtAt?.length)
    .map((l) => ({ l, r: rhythm(l.boughtAt, now)! }))
    .sort((a, b) =>
      order === 'most' ? b.r.times - a.r.times || a.r.lastDays - b.r.lastDays : a.r.lastDays - b.r.lastDays,
    )

  return (
    <Sheet title="Purchase history" onClose={onClose}>
      {rows.length === 0 ? (
        <p className="muted">Nothing yet. Things you check off show up here.</p>
      ) : (
        <>
          <div className="segmented history-order" role="group" aria-label="Sort by">
            <button className={order === 'recent' ? 'on' : ''} onClick={() => pick('recent')}>
              Recent
            </button>
            <button className={order === 'most' ? 'on' : ''} onClick={() => pick('most')}>
              Most bought
            </button>
          </div>
          <p className="muted small">Tap + Add on anything you need. It stays open so you can add several.</p>
          <ul className="history">
            {rows.map(({ l, r }) => (
              <li key={l.key}>
                <span className="history-text">
                  <span>
                    {l.name}
                    {r.due && <span className="tag">due</span>}
                  </span>
                  <span className="item-note">
                    {order === 'most' && `${r.times} time${r.times === 1 ? '' : 's'} · `}
                    {`Last bought ${daysAgo(r.lastDays)}`}
                    {l.lastBoughtStore ? ` at ${l.lastBoughtStore}` : ''}
                    {r.everyDays ? ` · usually every ${r.everyDays} day${r.everyDays === 1 ? '' : 's'}` : ''}
                  </span>
                </span>
                {onList.has(itemKey(l.name)) ? (
                  <span className="muted small on-list">✓ On list</span>
                ) : (
                  <button className="btn small" onClick={() => onAdd(l)} aria-label={`Add ${l.name}`}>
                    + Add
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  )
}
