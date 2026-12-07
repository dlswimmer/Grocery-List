import type { Shopper } from '../types'

export function ShoppingNow({ shoppers, now }: { shoppers: Shopper[]; now: number }) {
  if (!shoppers.length) return null
  return (
    <p className="shopping-now" role="status">
      {shoppers.map((s) => {
        const mins = Math.max(0, Math.round((now - s.at) / 60000))
        return (
          <span key={`${s.name}:${s.store}`}>
            🛒 <strong>{s.name || 'Someone'}</strong> is shopping at {s.store || 'the store'} now
            <span className="muted small"> · {mins < 1 ? 'just now' : `${mins} min ago`}</span>
          </span>
        )
      })}
    </p>
  )
}
