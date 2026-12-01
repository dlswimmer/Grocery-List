import { useMemo, useState } from 'react'
import { useItems, useLearned } from '../hooks/useFirestore'
import { addItem, clearChecked, deleteItem, setChecked, updateItem } from '../lib/db'
import { groupItems, type GroupMode } from '../lib/group'
import { buildIndex } from '../lib/suggest'
import { itemKey } from '../lib/text'
import type { GroceryList, Item } from '../types'
import { AddItemBar, type NewItem } from './AddItemBar'
import { EditItemSheet } from './EditItemSheet'
import { ItemRow } from './ItemRow'

function loadMode(): GroupMode {
  try {
    return localStorage.getItem('groupMode') === 'category' ? 'category' : 'aisle'
  } catch {
    return 'aisle'
  }
}

export function ListView({ list, uid }: { list: GroceryList; uid: string }) {
  const items = useItems(list.id)
  const learned = useLearned(list.id)
  const [mode, setMode] = useState<GroupMode>(loadMode)
  const [editing, setEditing] = useState<string | null>(null)
  const [showCart, setShowCart] = useState(false)
  const [toast, setToast] = useState<{ text: string; itemName?: string } | null>(null)

  const index = useMemo(() => buildIndex(learned, list.store), [learned, list.store])
  const open = items.filter((i) => !i.checked)
  const done = items.filter((i) => i.checked)
  const groups = useMemo(() => groupItems(open, mode), [open, mode])
  const editingItem = items.find((i) => i.id === editing)

  const flash = (text: string, itemName?: string) => {
    setToast({ text, itemName })
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 3500)
  }

  const onAdd = (n: NewItem) => {
    const existing = items.find((i) => itemKey(i.name) === itemKey(n.name))
    if (existing && !existing.checked) {
      if (n.quantity && n.quantity !== existing.quantity) updateItem(list, existing, { quantity: n.quantity })
      flash(`${existing.name} is already on the list`)
      return
    }
    if (existing) {
      setChecked(list.id, existing.id, false)
      if (n.quantity !== existing.quantity) updateItem(list, existing, { quantity: n.quantity })
      flash(`Moved ${existing.name} back to the list`)
      return
    }
    addItem(list, uid, n)
    flash(`Added ${n.name} to ${n.aisle ? `aisle ${n.aisle}` : n.category}`, n.name)
  }

  const changeMode = (m: GroupMode) => {
    setMode(m)
    try {
      localStorage.setItem('groupMode', m)
    } catch {
      /* private mode */
    }
  }

  const editByName = (name: string) => {
    const it = items.find((i) => itemKey(i.name) === itemKey(name))
    if (it) setEditing(it.id)
    setToast(null)
  }

  return (
    <>
      <AddItemBar index={index} items={items} onAdd={onAdd} />

      <div className="toolbar">
        <span className="muted small">
          {open.length} to get{list.store ? ` at ${list.store}` : ''}
        </span>
        <div className="segmented" role="group" aria-label="Group by">
          <button className={mode === 'aisle' ? 'on' : ''} onClick={() => changeMode('aisle')}>
            Aisle
          </button>
          <button className={mode === 'category' ? 'on' : ''} onClick={() => changeMode('category')}>
            Category
          </button>
        </div>
      </div>

      {open.length === 0 && (
        <p className="empty muted">
          {done.length ? 'All done! 🎉' : 'Nothing on the list yet. Start typing above.'}
        </p>
      )}

      {groups.map((g) => (
        <section key={g.key} className="group">
          <h2 className="group-title">{g.label}</h2>
          <ul className="items">
            {g.items.map((item: Item) => (
              <ItemRow
                key={item.id}
                item={item}
                showAisle={mode === 'category'}
                onToggle={() => setChecked(list.id, item.id, true)}
                onEdit={() => setEditing(item.id)}
              />
            ))}
          </ul>
        </section>
      ))}

      {done.length > 0 && (
        <section className="group cart">
          <div className="cart-header">
            <button className="link" onClick={() => setShowCart((s) => !s)} aria-expanded={showCart}>
              {showCart ? '▾' : '▸'} In the cart ({done.length})
            </button>
            <button
              className="btn small"
              onClick={() => {
                if (confirm(`Clear ${done.length} checked item${done.length === 1 ? '' : 's'}?`)) {
                  void clearChecked(list.id, items)
                }
              }}
            >
              Clear
            </button>
          </div>
          {showCart && (
            <ul className="items">
              {done.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  showAisle={false}
                  onToggle={() => setChecked(list.id, item.id, false)}
                  onEdit={() => setEditing(item.id)}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.itemName && (
            <button className="link" onClick={() => editByName(toast.itemName!)}>
              Change
            </button>
          )}
        </div>
      )}

      {editingItem && (
        <EditItemSheet
          item={editingItem}
          store={list.store}
          onSave={(changes) => updateItem(list, editingItem, changes)}
          onDelete={() => deleteItem(list.id, editingItem.id)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
