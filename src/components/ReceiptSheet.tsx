import { useMemo, useState } from 'react'
import type { ReceiptSave } from '../lib/db'
import { formatPrice } from '../lib/price'
import { pickStore, priceChange, unitPrice } from '../lib/receipt'
import type { ReceiptResult } from '../lib/server'
import { itemKey, storeKey } from '../lib/text'
import type { LearnedItem } from '../types'
import { Sheet } from './Sheet'

/** When it was bought: the date on the receipt, or now if it can't be read (or is today). */
function dateOf(read: string, now = Date.now()): number {
  const m = read.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return now
  const at = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime()
  const today = new Date(now)
  const sameDay = new Date(at).toDateString() === today.toDateString()
  return sameDay || at > now || now - at > 400 * 86_400_000 ? now : at
}

/** Check what was read off a receipt, then save the prices. */
export function ReceiptSheet({
  result,
  stores,
  current,
  learned,
  inCart,
  onMorePhotos,
  onSave,
  onClose,
}: {
  result: ReceiptResult
  stores: string[]
  current: string
  learned: LearnedItem[]
  /** Keys of items checked off on the list. */
  inCart: Set<string>
  /** Take another photo of the same (long) receipt. */
  onMorePhotos?: () => void
  onSave: (r: ReceiptSave, ups: number) => void
  onClose: () => void
}) {
  const [store, setStore] = useState(() => pickStore(stores, current, result.store))
  const [rows, setRows] = useState(() => result.lines.map((l) => ({ ...l, keep: true })))
  const date = useMemo(() => dateOf(result.date), [result.date])
  const known = useMemo(() => new Map(learned.map((l) => [l.key, l])), [learned])

  const shown = rows.map((r) => {
    const each = unitPrice(r)
    const before = known.get(itemKey(r.name))?.prices?.[storeKey(store)]
    return { ...r, each, change: priceChange(before, each), cart: inCart.has(itemKey(r.name)) }
  })
  const kept = shown.filter((r) => r.keep && r.name.trim())
  const total = result.total ?? Math.round(rows.reduce((n, r) => n + r.price, 0) * 100) / 100
  const ups = kept.filter((r) => r.change?.up).length

  const set = (i: number, change: Partial<(typeof rows)[number]>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...change } : r)))

  return (
    <Sheet title="Receipt" onClose={onClose}>
      <div className="receipt-head">
        <label>
          Store{' '}
          <select value={store} onChange={(e) => setStore(e.target.value)}>
            {stores.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <span className="muted small">
          {new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {formatPrice(total)}
          {result.total == null && ' (no total found)'}
        </span>
      </div>
      <p className="muted small">Uncheck anything that looks wrong. Tap a name to fix it.</p>
      <ul className="receipt-lines">
        {shown.map((r, i) => (
          <li key={i} className={r.keep ? '' : 'skipped'}>
            <input
              type="checkbox"
              checked={r.keep}
              onChange={(e) => set(i, { keep: e.target.checked })}
              aria-label={`Save ${r.name}`}
            />
            <span className="receipt-text">
              <input
                className="receipt-name"
                value={r.name}
                onChange={(e) => set(i, { name: e.target.value })}
                aria-label="Item name"
              />
              <span className="item-note">
                {r.text}
                {r.cart && ' · in cart ✓'}
              </span>
            </span>
            <span className="receipt-price">
              <span>{r.quantity > 1 && Number.isInteger(r.quantity) ? `${r.quantity} × ${formatPrice(r.each)}` : formatPrice(r.each)}</span>
              {r.change && (
                <span className={r.change.up ? 'price-up' : 'price-down'}>
                  {r.change.up ? '▲' : '▼'} {formatPrice(r.change.by)}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      {onMorePhotos && (
        <p className="muted small">
          Long receipt?{' '}
          <button className="link small" onClick={onMorePhotos}>
            📷 Add a photo of the rest
          </button>
        </p>
      )}
      <button
        className="btn primary big receipt-save"
        disabled={!kept.length || !store}
        onClick={() =>
          onSave(
            {
              store,
              date,
              total,
              lines: kept.map((r) => ({ name: r.name.trim(), category: r.category, price: r.each })),
            },
            ups,
          )
        }
      >
        Save {kept.length} price{kept.length === 1 ? '' : 's'}
      </button>
    </Sheet>
  )
}
