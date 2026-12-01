import { useRef, useState, type PointerEvent } from 'react'
import { formatPrice } from '../lib/price'
import type { Item } from '../types'

const THRESHOLD = 90 // px of horizontal drag that commits a swipe

/**
 * One list item. Tap the circle (or swipe either way) to put it in the cart;
 * tap the item to see and edit its details.
 */
export function ItemRow({
  item,
  showAisle,
  showStore,
  addedBy,
  onToggle,
  onEdit,
}: {
  item: Item
  showAisle: boolean
  showStore: boolean
  /** Name of whoever added it, when that wasn't you. */
  addedBy?: string
  onToggle: () => void
  onEdit: () => void
}) {
  const [dx, setDx] = useState(0)
  const start = useRef<{ x: number; y: number; id: number } | null>(null)
  const swiping = useRef(false)
  const suppressClick = useRef(false)

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    swiping.current = false
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current
    if (!s || s.id !== e.pointerId) return
    const x = e.clientX - s.x
    const y = e.clientY - s.y
    if (!swiping.current) {
      if (Math.abs(y) > 10 && Math.abs(y) > Math.abs(x)) {
        start.current = null // vertical scroll wins
        return
      }
      if (Math.abs(x) < 10) return
      swiping.current = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    setDx(x)
  }
  const up = () => {
    const committed = swiping.current
    start.current = null
    swiping.current = false
    if (!committed) return
    suppressClick.current = true
    setTimeout(() => (suppressClick.current = false), 50)
    if (Math.abs(dx) > THRESHOLD) onToggle()
    setDx(0)
  }

  const action = item.checked ? 'Put back' : 'Got it'

  return (
    <li className={`item ${item.checked ? 'checked' : ''}`}>
      {dx !== 0 && (
        <div className={`swipe-bg ${dx > 0 ? 'right' : 'left'} ${Math.abs(dx) > THRESHOLD ? 'ready' : ''}`} aria-hidden>
          <span>{action}</span>
        </div>
      )}
      <div
        className="item-slide"
        style={dx ? { transform: `translateX(${dx}px)`, transition: 'none' } : undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          start.current = null
          swiping.current = false
          setDx(0)
        }}
      >
        <button
          className="check-btn"
          onClick={() => !suppressClick.current && onToggle()}
          aria-pressed={item.checked}
          aria-label={item.checked ? `Put ${item.name} back on the list` : `Got ${item.name}`}
        >
          <span className="check" aria-hidden>
            {item.checked ? '✓' : ''}
          </span>
        </button>
        <button
          className="item-main"
          onClick={() => !suppressClick.current && onEdit()}
          aria-label={`${item.name}: details`}
        >
          <span className="item-text">
            <span className="item-name">
              {item.quantity && <span className="qty">{item.quantity}</span>}
              {item.name}
            </span>
            {(item.note || (showAisle && item.aisle) || (showStore && item.store) || addedBy) && (
              <span className="item-note">
                {[
                  showStore && item.store ? `${item.store} only` : '',
                  showAisle && item.aisle ? `Aisle ${item.aisle}` : '',
                  item.note,
                  addedBy ? `from ${addedBy}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </span>
          {typeof item.price === 'number' && <span className="item-price">{formatPrice(item.price)}</span>}
        </button>
      </div>
    </li>
  )
}
