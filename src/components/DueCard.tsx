import { daysAgo, everyText, type DueSuggestion } from '../lib/history'

/** "You usually buy these about now": a nudge from purchase history. Nothing is added unless tapped. */
export function DueCard({
  items,
  onAdd,
  onDismiss,
}: {
  items: DueSuggestion[]
  onAdd: (s: DueSuggestion) => void
  onDismiss: (s: DueSuggestion) => void
}) {
  if (!items.length) return null
  return (
    <section className="due-card" aria-label="Usually bought about now">
      <p className="due-card-title">Running low? You usually buy:</p>
      <ul>
        {items.map((s) => (
          <li key={s.key}>
            <span className="history-text">
              <span>{s.name}</span>
              <span className="item-note">
                About {everyText(s.everyDays)} · last bought {daysAgo(s.lastDays)}
              </span>
            </span>
            <button className="btn small primary" onClick={() => onAdd(s)} aria-label={`Add ${s.name}`}>
              + Add
            </button>
            <button className="icon-btn small" onClick={() => onDismiss(s)} aria-label={`Not now for ${s.name}`} title="Not now">
              ✕
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
