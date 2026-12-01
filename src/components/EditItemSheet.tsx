import { useState } from 'react'
import { CATEGORIES } from '../data/categories'
import type { Item } from '../types'
import { Sheet } from './Sheet'

export function EditItemSheet({
  item,
  store,
  onSave,
  onDelete,
  onClose,
}: {
  item: Item
  store: string
  onSave: (changes: Partial<Item>) => void
  onDelete: () => void
  onClose: () => void
}) {
  const [name, setName] = useState(item.name)
  const [quantity, setQuantity] = useState(item.quantity)
  const [category, setCategory] = useState(item.category)
  const [aisle, setAisle] = useState(item.aisle)
  const [note, setNote] = useState(item.note)
  const categories = (CATEGORIES as readonly string[]).includes(category)
    ? CATEGORIES
    : [...CATEGORIES, category]

  const save = () => {
    const changes: Partial<Item> = {}
    if (name.trim() && name.trim() !== item.name) changes.name = name.trim()
    if (quantity !== item.quantity) changes.quantity = quantity.trim()
    if (category !== item.category) changes.category = category
    if (aisle !== item.aisle) changes.aisle = aisle.trim()
    if (note !== item.note) changes.note = note.trim()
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
          <label>
            Aisle{store ? ` at ${store}` : ''}
            <input
              value={aisle}
              onChange={(e) => setAisle(e.target.value)}
              placeholder="7, Back…"
              inputMode="text"
            />
          </label>
        </div>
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
        <p className="muted small">Category and aisle are remembered for next time.</p>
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
