import { useState } from 'react'
import { count } from '../lib/metrics'
import { CATEGORIES } from '../data/categories'
import { formatPrice, parsePrice, priceChanges } from '../lib/price'
import type { Item, PricePoint } from '../types'
import { Sheet } from './Sheet'

export function EditItemSheet({
  item,
  stores,
  currentStore,
  priceHistory,
  onSave,
  onDelete,
  onClose,
}: {
  item: Item
  stores: string[]
  currentStore: string
  /** Prices seen at the current store. */
  priceHistory?: PricePoint[]
  onSave: (changes: Partial<Item>) => void
  onDelete: () => void
  onClose: () => void
}) {
  const [name, setName] = useState(item.name)
  const [quantity, setQuantity] = useState(item.quantity)
  const [category, setCategory] = useState(item.category)
  const [aisle, setAisle] = useState(item.aisle)
  const [note, setNote] = useState(item.note)
  const [store, setStore] = useState(item.store)
  const [price, setPrice] = useState(typeof item.price === 'number' ? item.price.toFixed(2) : '')
  const priceSteps = priceChanges(priceHistory)
  const storeOptions = item.store && !stores.includes(item.store) ? [...stores, item.store] : stores
  const categories = (CATEGORIES as readonly string[]).includes(category)
    ? CATEGORIES
    : [...CATEGORIES, category]

  const save = () => {
    const changes: Partial<Item> = {}
    if (name.trim() && name.trim() !== item.name) changes.name = name.trim()
    if (quantity !== item.quantity) changes.quantity = quantity.trim()
    if (category !== item.category) {
      changes.category = category
      count('editCategory')
    }
    if (aisle.trim() !== item.aisle) {
      changes.aisle = aisle.trim()
      // Changing a known aisle, not filling in a missing one.
      if (item.aisle) count('editAisle')
    }
    if (note !== item.note) changes.note = note.trim()
    if (store !== item.store) changes.store = store
    const p = parsePrice(price)
    if (p !== (item.price ?? null)) changes.price = p
    if (Object.keys(changes).length) onSave(changes)
    onClose()
  }

  return (
    <Sheet title="Edit item" onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="row">
          <label>
            Quantity
            <input value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="2, 1 lb…" />
          </label>
          {currentStore && (
            <label>
              Aisle at {currentStore}
              <input
                value={aisle}
                onChange={(e) => setAisle(e.target.value)}
                placeholder="7, Back…"
                inputMode="text"
              />
            </label>
          )}
        </div>
        <label>
          Price{currentStore ? ` at ${currentStore}` : ''} (optional)
          <input
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder={typeof item.price === 'number' ? formatPrice(item.price) : '$0.00'}
            inputMode="decimal"
          />
        </label>
        {item.barcode && (
          <p className="muted small">
            {item.barcode.length >= 8 ? 'UPC' : 'Item #'} {item.barcode}
          </p>
        )}
        {priceSteps.length > 0 && (
          <p className="muted small price-history">
            Price history at {currentStore}:{' '}
            {priceSteps
              .map((x) => `${formatPrice(x.p)} (${new Date(x.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`)
              .join(' · ')}
          </p>
        )}
        {stores.length > 0 && (
          <label>
            Buy at
            <select value={store} onChange={(e) => setStore(e.target.value)}>
              <option value="">Any store</option>
              {storeOptions.map((s) => (
                <option key={s} value={s}>
                  {s} only
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Note
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Brand, size…" />
        </label>
        <p className="muted small">
          {currentStore
            ? `Category, store and aisle at ${currentStore} are remembered for next time.`
            : 'Category and store are remembered for next time. Pick a store to set its aisle.'}
        </p>
        <div className="actions">
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              onDelete()
              onClose()
            }}
          >
            Delete
          </button>
          <button type="submit" className="btn primary">
            Save
          </button>
        </div>
      </form>
    </Sheet>
  )
}
