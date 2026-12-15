import { Sheet } from './Sheet'

export interface MoreMenuEntry {
  icon: string
  label: string
  /** Small grey line under the label, like "3 to use soon". */
  hint?: string
  /** Shown as a red count bubble. */
  badge?: number
  run: () => void
}

/**
 * The ☰ menu: everything that isn't the list itself (pantry, recipes,
 * history, settings…), so the main screen stays about adding and shopping.
 */
export function MoreMenu({ entries, onClose }: { entries: MoreMenuEntry[]; onClose: () => void }) {
  return (
    <Sheet title="Menu" onClose={onClose}>
      <ul className="more-menu">
        {entries.map((e) => (
          <li key={e.label}>
            <button
              className="more-item"
              onClick={() => {
                onClose()
                e.run()
              }}
            >
              <span className="more-icon" aria-hidden>
                {e.icon}
              </span>
              <span className="more-text">
                <span>{e.label}</span>
                {e.hint && <span className="muted small">{e.hint}</span>}
              </span>
              {!!e.badge && <span className="soon-count">{e.badge}</span>}
              <span className="more-chev" aria-hidden>
                ›
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
