import { useReceipts } from '../hooks/useFirestore'
import { deleteReceipt } from '../lib/db'
import { formatPrice } from '../lib/price'
import { monthLabel, monthlySpend, recentJumps } from '../lib/receipt'
import type { LearnedItem } from '../types'
import { ConfirmButton } from './ConfirmButton'
import { Sheet } from './Sheet'

/** Spend per month and store from scanned receipts, plus recent price changes. */
export function SpendingSheet({
  listId,
  stores,
  learned,
  onScan,
  onClose,
}: {
  listId: string
  stores: string[]
  learned: LearnedItem[]
  /** Scan a receipt (left out where photos can't be read). */
  onScan?: () => void
  onClose: () => void
}) {
  const receipts = useReceipts(listId)
  const months = monthlySpend(receipts)
  const jumps = recentJumps(learned, stores).slice(0, 15)

  return (
    <Sheet title="Spending" onClose={onClose}>
      {onScan && (
        <p>
          <button className="btn" onClick={onScan}>
            📷 Scan a receipt
          </button>
        </p>
      )}
      {months.length === 0 ? (
        <p className="muted">
          Nothing yet. After you check out, scan the receipt{onScan ? '' : ' (📷 needs a Claude key, in Your lists)'}.
          The app saves what each thing cost and adds up what you spend at each store.
        </p>
      ) : (
        months.map((m) => (
          <section key={m.month} className="spend-month">
            <h3>
              {monthLabel(m.month)} <span>{formatPrice(m.total)}</span>
            </h3>
            <ul className="history">
              {m.stores.map((s) => (
                <li key={s.store}>
                  <span className="history-text">
                    <span>{s.store}</span>
                    <span className="item-note">
                      {s.trips} trip{s.trips === 1 ? '' : 's'}
                    </span>
                  </span>
                  <span>{formatPrice(s.total)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {jumps.length > 0 && (
        <section className="spend-month">
          <h3>Price changes</h3>
          <ul className="history">
            {jumps.map((j) => (
              <li key={`${j.name}-${j.store}`}>
                <span className="history-text">
                  <span>{j.name}</span>
                  <span className="item-note">
                    {j.store}: {formatPrice(j.before)} → {formatPrice(j.now)}
                  </span>
                </span>
                <span className={j.change.up ? 'price-up' : 'price-down'}>
                  {j.change.up ? '▲' : '▼'} {j.change.pct}%
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {receipts.length > 0 && (
        <section className="spend-month">
          <h3>Receipts</h3>
          <ul className="history">
            {receipts.slice(0, 20).map((r) => (
              <li key={r.id}>
                <span className="history-text">
                  <span>
                    {r.store} · {formatPrice(r.total)}
                  </span>
                  <span className="item-note">
                    {new Date(r.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ·{' '}
                    {r.items.length} item{r.items.length === 1 ? '' : 's'}
                  </span>
                </span>
                <ConfirmButton className="btn small" confirmLabel="Remove?" onConfirm={() => void deleteReceipt(listId, r.id)}>
                  Remove
                </ConfirmButton>
              </li>
            ))}
          </ul>
          <p className="muted small">Removing a receipt takes it out of the totals. Prices it saved stay.</p>
        </section>
      )}
    </Sheet>
  )
}
