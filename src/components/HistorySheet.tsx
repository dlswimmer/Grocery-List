import { daysAgo, rhythm } from '../lib/history'
import type { LearnedItem } from '../types'
import { Sheet } from './Sheet'

/** What you've bought lately, newest first, with how often you buy it. */
export function HistorySheet({
  learned,
  onAdd,
  onClose,
}: {
  learned: LearnedItem[]
  onAdd: (item: LearnedItem) => void
  onClose: () => void
}) {
  const now = Date.now()
  const rows = learned
    .filter((l) => l.boughtAt?.length)
    .map((l) => ({ l, r: rhythm(l.boughtAt, now)! }))
    .sort((a, b) => a.r.lastDays - b.r.lastDays)

  return (
    <Sheet title="Purchase history" onClose={onClose}>
      {rows.length === 0 ? (
        <p className="muted">Nothing yet. Things you check off show up here.</p>
      ) : (
        <ul className="history">
          {rows.map(({ l, r }) => (
            <li key={l.key}>
              <span className="history-text">
                <span>
                  {l.name}
                  {r.due && <span className="tag">due</span>}
                </span>
                <span className="item-note">
                  {`Last bought ${daysAgo(r.lastDays)}`}
                  {l.lastBoughtStore ? ` at ${l.lastBoughtStore}` : ''}
                  {r.everyDays ? ` · usually every ${r.everyDays} day${r.everyDays === 1 ? '' : 's'}` : ''}
                </span>
              </span>
              <button className="btn small" onClick={() => onAdd(l)} aria-label={`Add ${l.name}`}>
                + Add
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
