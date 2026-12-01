/** Chips for choosing which store this phone is shopping at. */
export function StorePicker({
  stores,
  current,
  onPick,
  onAdd,
}: {
  stores: string[]
  current: string
  onPick: (store: string) => void
  onAdd: () => void
}) {
  return (
    <div className="store-picker" role="radiogroup" aria-label="Store you're shopping at">
      {['', ...stores].map((s) => (
        <button
          key={s || '_any'}
          role="radio"
          aria-checked={s === current}
          className={`chip ${s === current ? 'on' : ''}`}
          onClick={() => onPick(s)}
        >
          {s || 'Any store'}
        </button>
      ))}
      <button className="chip add" onClick={onAdd} aria-label="Add a store">
        + Store
      </button>
    </div>
  )
}
