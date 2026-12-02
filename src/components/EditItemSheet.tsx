import { useRef, useState } from 'react'
import type { TagResult } from '../lib/server'
import { noteFor } from '../lib/photoMatch'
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
  onScan,
  onGot,
  onSave,
  onDelete,
  onClose,
}: {
  item: Item
  stores: string[]
  currentStore: string
  /** Prices seen at the current store. */
  priceHistory?: PricePoint[]
  /** Read a shelf-tag photo for this item. Leave out where photos can't be read. */
  onScan?: (photo: File) => Promise<TagResult | null>
  /** Put it in the cart (a tag scanned here means you're getting it). */
  onGot?: () => void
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
  const [barcode] = useState(item.barcode ?? '')
  const [scan, setScan] = useState<'idle' | 'reading' | string>('idle')
  const photoRef = useRef<HTMLInputElement>(null)
  const priceSteps = priceChanges(priceHistory)

  /**
   * Scanning the tag here means you're getting it: save the tag's price, code
   * and brand (with anything else changed above) and put it in the cart.
   */
  const scanTag = async (photo: File) => {
    if (!onScan) return
    setScan('reading')
    try {
      const r = await onScan(photo)
      if (!r) {
        setScan("Couldn't find a product in that photo. Try again closer to the tag.")
        return
      }
      const brand = noteFor(r.brand, name)
      save({
        price: r.price != null ? r.price.toFixed(2) : price,
        barcode: r.code || barcode,
        note: brand && !note.trim() ? brand : note,
      })
      if (!item.checked) onGot?.()
    } catch (e) {
      setScan(e instanceof Error && e.message ? e.message : "Couldn't read the photo.")
    }
  }

  const storeOptions = item.store && !stores.includes(item.store) ? [...stores, item.store] : stores
  const categories = (CATEGORIES as readonly string[]).includes(category)
    ? CATEGORIES
    : [...CATEGORIES, category]

  const save = (scanned?: { price: string; barcode: string; note: string }) => {
    const v = { price, barcode, note, ...scanned }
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
    if (v.note !== item.note) changes.note = v.note.trim()
    if (store !== item.store) changes.store = store
    const p = parsePrice(v.price)
    if (p !== (item.price ?? null)) changes.price = p
    if (v.barcode && v.barcode !== (item.barcode ?? '')) changes.barcode = v.barcode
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
        {onScan && (
          <div className="row scan-row">
            <button
              type="button"
              className="btn"
              disabled={scan === 'reading'}
              onClick={() => photoRef.current?.click()}
            >
              {scan === 'reading' ? 'Reading…' : '📷 Scan the tag and get it'}
            </button>
            <input
              ref={photoRef}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void scanTag(file)
              }}
            />
          </div>
        )}
        {scan !== 'idle' && scan !== 'reading' && <p className="muted small">{scan}</p>}
        {barcode && (
          <p className="muted small">
            {barcode.length >= 8 ? 'UPC' : 'Item #'} {barcode}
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
