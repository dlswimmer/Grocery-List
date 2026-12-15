import { daysLeft } from '../lib/pantry'
import type { PantryItem } from '../types'

function when(expires: string, now: number): string {
  const d = daysLeft(expires, now) ?? 0
  if (d < 0) return 'expired'
  if (d === 0) return 'today'
  if (d === 1) return 'tomorrow'
  return `${d} days`
}

/** "Use soon: Spinach (expired), Yogurt (tomorrow)" from the pantry. Tap to open it. */
export function UseSoon({ items, onOpen }: { items: PantryItem[]; onOpen: () => void }) {
  if (!items.length) return null
  const now = Date.now()
  const shown = items.slice(0, 4)
  return (
    <button className="use-soon" onClick={onOpen} aria-label="Use soon: open the pantry">
      <span className="use-soon-title">Use soon:</span>{' '}
      {shown.map((p, i) => (
        <span key={p.id}>
          {i > 0 && ', '}
          {p.name} <span className={(daysLeft(p.expires, now) ?? 0) < 0 ? 'gone' : 'soon'}>({when(p.expires, now)})</span>
        </span>
      ))}
      {items.length > shown.length && ` and ${items.length - shown.length} more`}
    </button>
  )
}
