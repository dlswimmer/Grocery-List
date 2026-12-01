import type { Item } from '../types'

export function ItemRow({
  item,
  showAisle,
  showStore,
  onToggle,
  onEdit,
}: {
  item: Item
  showAisle: boolean
  showStore: boolean
  onToggle: () => void
  onEdit: () => void
}) {
  return (
    <li className={`item ${item.checked ? 'checked' : ''}`}>
      <button className="item-main" onClick={onToggle} aria-pressed={item.checked}>
        <span className="check" aria-hidden>
          {item.checked ? '✓' : ''}
        </span>
        <span className="item-text">
          <span className="item-name">
            {item.quantity && <span className="qty">{item.quantity}</span>}
            {item.name}
          </span>
          {(item.note || (showAisle && item.aisle) || (showStore && item.store)) && (
            <span className="item-note">
              {[
                showStore && item.store ? `${item.store} only` : '',
                showAisle && item.aisle ? `Aisle ${item.aisle}` : '',
                item.note,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </span>
      </button>
      <button className="icon-btn edit" onClick={onEdit} aria-label={`Edit ${item.name}`}>
        ⋯
      </button>
    </li>
  )
}
