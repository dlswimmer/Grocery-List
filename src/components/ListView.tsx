import { useEffect, useMemo, useRef, useState } from 'react'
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
import { Usuals } from './Usuals'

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
  userName,
  onManageStores,
}: {
  list: GroceryList
  uid: string
  userName: string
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
  const [toast, setToast] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null)
  // Deletes wait a few seconds so they can be undone.
  const [pendingDelete, setPendingDelete] = useState<Set<string>>(new Set())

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

  const live = items.filter((i) => !pendingDelete.has(i.id))
  const open = live.filter((i) => !i.checked)
  const visible = open.filter(here).map(withAisle)
  const elsewhere = open.filter((i) => !here(i))
  const done = live.filter((i) => i.checked)
  const groups = useMemo(() => groupItems(visible, current ? mode : 'category'), [visible, mode, current])
  const editingItem = items.find((i) => i.id === editing)

  const flash = (text: string, action?: { label: string; run: () => void }) => {
    setToast({ text, action })
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 4000)
  }

  const remove = (item: Item) => {
    setPendingDelete((s) => new Set(s).add(item.id))
    const timer = window.setTimeout(() => deleteItem(list.id, item.id), 4000)
    flash(`Deleted ${item.name}`, {
      label: 'Undo',
      run: () => {
        clearTimeout(timer)
        setPendingDelete((s) => {
          const next = new Set(s)
          next.delete(item.id)
          return next
        })
        setToast(null)
      },
    })
  }

  const onListKeys = useMemo(() => new Set(open.map((i) => itemKey(i.name))), [open])
  const usuals = useMemo(
    () =>
      learned
        .filter((l) => (l.useCount ?? 0) >= 2 && !onListKeys.has(l.key))
        .filter((l) => !current || !l.store || storeKey(l.store) === storeKey(current))
        .sort((a, b) => (b.useCount ?? 0) - (a.useCount ?? 0))
        .slice(0, 12),
    [learned, onListKeys, current],
  )

  // Let people know when someone else adds something while they're looking.
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (seen.current === null) {
      if (items.length) seen.current = new Set(items.map((i) => i.id))
      return
    }
    const fresh = items.filter((i) => !seen.current!.has(i.id))
    fresh.forEach((i) => seen.current!.add(i.id))
    const theirs = fresh.filter((i) => i.addedBy !== uid)
    if (theirs.length) {
      const who = theirs[0].addedByName || 'Someone'
      flash(theirs.length === 1 ? `${who} just added ${theirs[0].name}` : `${who} just added ${theirs.length} items`)
    }
  }, [items, uid])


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
    addItem(list, { uid, name: userName }, current, n)
    const where = [n.aisle ? `aisle ${n.aisle}` : n.category, n.store && `${n.store} only`].filter(Boolean).join(', ')
    flash(`Added ${n.name} to ${where}`, { label: 'Change', run: () => editByName(n.name) })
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
      addedBy={item.addedBy !== uid ? item.addedByName : undefined}
      onToggle={() => setChecked(list.id, item.id, !item.checked)}
      onEdit={() => setEditing(item.id)}
      onDelete={() => remove(item)}
    />
  )

  return (
    <>
      <AddItemBar index={index} items={items} onAdd={onAdd} />
      <StorePicker stores={list.stores} current={current} onPick={setStore} onAdd={onManageStores} />
      <Usuals
        items={usuals}
        onAdd={(u) =>
          onAdd({
            name: u.name,
            category: u.category,
            store: u.store ?? '',
            aisle: current ? (u.aisles?.[storeKey(current)] ?? '') : '',
            quantity: '',
          })
        }
      />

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
          {toast.action && (
            <button className="link" onClick={toast.action.run}>
              {toast.action.label}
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
          onDelete={() => remove(editingItem)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
