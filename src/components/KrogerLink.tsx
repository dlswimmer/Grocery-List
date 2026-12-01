import { useState } from 'react'
import { setKrogerStore } from '../lib/db'
import { findKrogerStores, type KrogerStore } from '../lib/server'
import { storeKey } from '../lib/text'
import type { GroceryList } from '../types'

/**
 * Link one of the list's stores to a King Soopers (or other Kroger) location,
 * so aisles there can be looked up automatically.
 */
export function KrogerLink({ list, store }: { list: GroceryList; store: string }) {
  const linked = list.kroger?.[storeKey(store)]
  const [open, setOpen] = useState(false)
  const [zip, setZip] = useState('')
  const [results, setResults] = useState<KrogerStore[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (linked) {
    return (
      <span className="kroger-link muted small">
        Aisles from {linked.name}.{' '}
        <button className="link small" onClick={() => void setKrogerStore(list.id, store, null)}>
          Unlink
        </button>
      </span>
    )
  }
  if (!open) {
    return (
      <button className="link small kroger-link" onClick={() => setOpen(true)}>
        Look up aisles (King Soopers)
      </button>
    )
  }
  const search = async () => {
    setBusy(true)
    setError(null)
    try {
      const stores = await findKrogerStores(zip.trim())
      setResults(stores)
      if (!stores.length) setError('No King Soopers stores found near that ZIP code.')
    } catch (e) {
      setError((e as Error).message.replace(/\s*\[\d+\]$/, ''))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="kroger-search">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          void search()
        }}
      >
        <input
          id={`kroger-zip-${storeKey(store)}`}
          value={zip}
          onChange={(e) => setZip(e.target.value)}
          placeholder="ZIP code"
          inputMode="numeric"
          maxLength={5}
          aria-label={`ZIP code near your ${store}`}
        />
        <button className="btn" type="submit" disabled={busy || !/^\d{5}$/.test(zip.trim())}>
          {busy ? 'Finding…' : 'Find'}
        </button>
      </form>
      {error && <p className="error small">{error}</p>}
      {results && results.length > 0 && (
        <ul className="kroger-results">
          {results.map((r) => (
            <li key={r.locationId}>
              <button
                className="list-choice"
                onClick={() => {
                  void setKrogerStore(list.id, store, { locationId: r.locationId, name: r.name })
                  setOpen(false)
                }}
              >
                <span>{r.name}</span>
                <span className="muted small">{r.address}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
