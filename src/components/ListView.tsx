import { useEffect, useMemo, useState } from 'react'
import { useItems, useLearned } from '../hooks/useFirestore'
import { addItem, clearChecked, deleteItem, setChecked, updateItem } from '../lib/db'
import { groupItems, type GroupMode } from '../lib/group'
import { buildIndex } from '../lib/suggest'
import { itemKey, storeKey } from '../lib/text'
import type { GroceryList, Item } from '../types'
import { AddItemBar, type NewItem } from './AddItemBar'
import { ConfirmButton } from './ConfirmButton'
import { EditItemSheet } from './EditItemSheet'
import { ItemRow } from './ItemRow'
import { StorePicker } from './StorePicker'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* private mode */
  }
}

export function ListView({
  list,
  uid,
  onManageStores,
}: {
  list: GroceryList
  uid: string
  onManageStores: () => void
}) {
  const items = useItems(list.id)
  const learned = useLearned(list.id)
  const [mode, setMode] = useState<GroupMode>(() => (read('groupMode') === 'category' ? 'category' : 'aisle'))
  // Which store this phone is shopping at. Per device, so two people can shop at different stores.
  const [store, setStore] = useState(() => read(`store:${list.id}`) ?? '')
  const [editing, setEditing] = useState<string | null>(null)
  const [showCart, setShowCart] = useState(false)
  const [showOther, setShowOther] = useState(false)
  const [toast, setToast] = useState<{ text: string; itemName?: string } | null>(null)

  // If the store was removed from the list, fall back to "Any store".
  const current = list.stores.some((s) => storeKey(s) === storeKey(store)) ? store : ''
  useEffect(() => write(`store:${list.id}`, current), [list.id, current])

  const index = useMemo(() => buildIndex(learned, current), [learned, current])
  const aisles = useMemo(() => {
    const m = new Map<string, string>()
    for (const l of learned) {
      const a = current ? l.aisles?.[storeKey(current)] : ''
      if (a) m.set(l.key, a)
    }
    return m
  }, [learned, current])

  // Aisle shown depends on the store being shopped.
  const withAisle = (i: Item): Item => ({ ...i, aisle: aisles.get(itemKey(i.name)) ?? '' })
  const here = (i: Item) => !current || !i.store || storeKey(i.store) === storeKey(current)

  const open = items.filter((i) => !i.checked)
  const visible = open.filter(here).map(withAisle)
  const elsewhere = open.filter((i) => !here(i))
  const done = items.filter((i) => i.checked)
  const groups = useMemo(() => groupItems(visible, current ? mode : 'category'), [visible, mode, current])
  const editingItem = items.find((i) => i.id === editing)

  const flash = (text: string, itemName?: string) => {
    setToast({ text, itemName })
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 3500)
  }

  const onAdd = (n: NewItem) => {
    const existing = items.find((i) => itemKey(i.name) === itemKey(n.name))
    if (existing && !existing.checked) {
      if (n.quantity && n.quantity !== existing.quantity) updateItem(list, current, existing, { quantity: n.quantity })
      flash(`${existing.name} is already on the list`)
      return
    }
    if (existing) {
      setChecked(list.id, existing.id, false)
      if (n.quantity !== existing.quantity) updateItem(list, current, existing, { quantity: n.quantity })
      flash(`Moved ${existing.name} back to the list`)
      return
    }
    addItem(list, uid, current, n)
    const where = [n.aisle ? `aisle ${n.aisle}` : n.category, n.store && `${n.store} only`].filter(Boolean).join(', ')
    flash(`Added ${n.name} to ${where}`, n.name)
  }

  const changeMode = (m: GroupMode) => {
    setMode(m)
    write('groupMode', m)
  }

  const editByName = (name: string) => {
    const it = items.find((i) => itemKey(i.name) === itemKey(name))
    if (it) setEditing(it.id)
    setToast(null)
  }

  const row = (item: Item, showAisle: boolean) => (
    <ItemRow
      key={item.id}
      item={item}
      showAisle={showAisle}
      showStore={!current || storeKey(item.store) !== storeKey(current)}
      onToggle={() => setChecked(list.id, item.id, !item.checked)}
      onEdit={() => setEditing(item.id)}
    />
  )

  return (
    <>
      <AddItemBar index={index} items={items} onAdd={onAdd} />
      <StorePicker stores={list.stores} current={current} onPick={setStore} onAdd={onManageStores} />

      <div className="toolbar">
        <span className="muted small">
          {visible.length} to get{current ? ` at ${current}` : ''}
        </span>
        {current && (
          <div className="segmented" role="group" aria-label="Group by">
            <button className={mode === 'aisle' ? 'on' : ''} onClick={() => changeMode('aisle')}>
              Aisle
            </button>
            <button className={mode === 'category' ? 'on' : ''} onClick={() => changeMode('category')}>
              Category
            </button>
          </div>
        )}
      </div>

      {visible.length === 0 && (
        <p className="empty muted">
          {open.length ? `Nothing else to get at ${current}.` : done.length ? 'All done! 🎉' : 'Nothing on the list yet. Start typing above.'}
        </p>
      )}

      {groups.map((g) => (
        <section key={g.key} className="group">
          <h2 className="group-title">{g.label}</h2>
          <ul className="items">{g.items.map((item) => row(item, mode === 'category'))}</ul>
        </section>
      ))}

      {elsewhere.length > 0 && (
        <section className="group">
          <button className="link" onClick={() => setShowOther((s) => !s)} aria-expanded={showOther}>
            {showOther ? '▾' : '▸'} For other stores ({elsewhere.length})
          </button>
          {showOther && <ul className="items">{elsewhere.map((item) => row(item, false))}</ul>}
        </section>
      )}

      {done.length > 0 && (
        <section className="group cart">
          <div className="cart-header">
            <button className="link" onClick={() => setShowCart((s) => !s)} aria-expanded={showCart}>
              {showCart ? '▾' : '▸'} In the cart ({done.length})
            </button>
            <ConfirmButton
              className="btn small"
              confirmLabel={`Clear ${done.length}?`}
              onConfirm={() => void clearChecked(list.id, items)}
            >
              Clear
            </ConfirmButton>
          </div>
          {showCart && <ul className="items">{done.map((item) => row(item, false))}</ul>}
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
          item={withAisle(editingItem)}
          stores={list.stores}
          currentStore={current}
          onSave={(changes) => updateItem(list, current, editingItem, changes)}
          onDelete={() => deleteItem(list.id, editingItem.id)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
