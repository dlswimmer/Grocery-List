import { useState } from 'react'
import { CATEGORIES } from '../data/categories'
import { placeMoved } from '../lib/walk'
import { Sheet } from './Sheet'

export interface PlacedItem {
  id: string
  name: string
  /** Its place in the walk now (same scale as learned places). */
  key: number
  category: string
  /** Placed by hand (not learned). */
  pinned: boolean
  /** Has a place of its own (by hand or learned), not just its section's. */
  placed: boolean
}

export interface ItemPlace {
  name: string
  category: string
  pos: number
}

/** Put a store's sections, or single items, in the order you walk them. */
export function WalkOrderSheet({
  store,
  order,
  learned = [],
  items = [],
  onSave,
  onUseLearned,
  onSaveItems,
  onResetItems,
  onClose,
}: {
  store: string
  /** Current saved order, or empty for the default. */
  order: string[]
  /** Sections in the order learned from your check-offs, earliest first. */
  learned?: string[]
  onSave: (order: string[]) => void
  /** Drop the hand-set order so the learned one is used. Only when a hand-set order exists. */
  onUseLearned?: () => void
  /** Items still to get here, in the order they're shown. */
  items?: PlacedItem[]
  /**
   * Save the items moved by hand, and the current spot of the others that had
   * none yet (so they stay put around the moved ones, and still learn).
   */
  onSaveItems?: (moved: ItemPlace[], others: ItemPlace[]) => void
  /** Forget hand-placed items so learned places are used again. */
  onResetItems?: (names: string[]) => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<'items' | 'sections'>(items.length > 1 && onSaveItems ? 'items' : 'sections')
  const initial = [...order.filter((c) => (CATEGORIES as readonly string[]).includes(c)), ...CATEGORIES.filter((c) => !order.includes(c))]
  const [list, setList] = useState<string[]>(initial)

  const move = (i: number, by: number) => {
    const j = i + by
    if (j < 0 || j >= list.length) return
    const next = list.slice()
    ;[next[i], next[j]] = [next[j], next[i]]
    setList(next)
  }

  return (
    <Sheet title={`How you walk ${store}`} onClose={onClose}>
      {items.length > 1 && onSaveItems && (
        <div className="segmented walk-tabs" role="group" aria-label="Arrange">
          <button className={tab === 'items' ? 'on' : ''} onClick={() => setTab('items')}>
            Items on the list
          </button>
          <button className={tab === 'sections' ? 'on' : ''} onClick={() => setTab('sections')}>
            Sections
          </button>
        </div>
      )}
      {tab === 'items' && onSaveItems ? (
        <ItemOrder items={items} store={store} onSave={onSaveItems} onReset={onResetItems} onClose={onClose} />
      ) : (
        <>
      <p className="muted small">
        Move sections into the order you reach them. Items without an aisle number follow this order at {store}.
      </p>
      {learned.length >= 2 && (
        <p className="muted small">
          Learned from your trips: {learned.join(' → ')}
          {onUseLearned ? '. Your hand-set order is used instead.' : '. This is used until you save your own order.'}
        </p>
      )}
      <ol className="walk-list">
        {list.map((c, i) => (
          <li key={c}>
            <span className="walk-n">{i + 1}</span>
            <span className="walk-name">{c}</span>
            <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${c} earlier`}>
              ↑
            </button>
            <button
              className="icon-btn"
              onClick={() => move(i, 1)}
              disabled={i === list.length - 1}
              aria-label={`Move ${c} later`}
            >
              ↓
            </button>
          </li>
        ))}
      </ol>
      <div className="actions">
        <button className="btn" onClick={() => setList([...CATEGORIES])}>
          Reset
        </button>
        {onUseLearned && (
          <button
            className="btn"
            onClick={() => {
              onUseLearned()
              onClose()
            }}
          >
            Use learned order
          </button>
        )}
        <button
          className="btn primary"
          onClick={() => {
            onSave(list)
            onClose()
          }}
        >
          Save order
        </button>
      </div>
        </>
      )}
    </Sheet>
  )
}

/** Move single items, e.g. when one thing in Dairy is at the other end of the store. */
function ItemOrder({
  items,
  store,
  onSave,
  onReset,
  onClose,
}: {
  items: PlacedItem[]
  store: string
  onSave: (moved: ItemPlace[], others: ItemPlace[]) => void
  onReset?: (names: string[]) => void
  onClose: () => void
}) {
  const [list, setList] = useState(items)
  const [moved, setMoved] = useState<Set<string>>(new Set())
  const pinned = items.filter((i) => i.pinned)

  const move = (i: number, by: number) => {
    const j = i + by
    if (j < 0 || j >= list.length) return
    const next = list.slice()
    ;[next[i], next[j]] = [next[j], next[i]]
    setList(next)
    setMoved((m) => new Set(m).add(list[i].id))
  }
  const save = () => {
    const keys = new Map(items.map((i) => [i.id, i.key]))
    const places = placeMoved(
      list.map((i) => i.id),
      keys,
      moved,
    )
    onSave(
      list.filter((i) => places.has(i.id)).map((i) => ({ name: i.name, category: i.category, pos: places.get(i.id)! })),
      list.filter((i) => !places.has(i.id) && !i.placed).map((i) => ({ name: i.name, category: i.category, pos: i.key })),
    )
    onClose()
  }

  return (
    <>
      <p className="muted small">
        Move an item to where you pick it up at {store}. Items learn their spot from the order you check them off,
        so you only need this to fix one.
      </p>
      <ol className="walk-list">
        {list.map((it, i) => (
          <li key={it.id} className={moved.has(it.id) ? 'moved' : undefined}>
            <span className="walk-n">{i + 1}</span>
            <span className="walk-name">
              {it.name}
              {it.pinned && !moved.has(it.id) && <span className="tag">placed</span>}
            </span>
            <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${it.name} earlier`}>
              ↑
            </button>
            <button
              className="icon-btn"
              onClick={() => move(i, 1)}
              disabled={i === list.length - 1}
              aria-label={`Move ${it.name} later`}
            >
              ↓
            </button>
          </li>
        ))}
      </ol>
      <div className="actions">
        {onReset && pinned.length > 0 && (
          <button
            className="btn"
            onClick={() => {
              onReset(pinned.map((i) => i.name))
              onClose()
            }}
          >
            Use learned spots
          </button>
        )}
        <button className="btn primary" onClick={save} disabled={!moved.size}>
          Save order
        </button>
      </div>
    </>
  )
}
