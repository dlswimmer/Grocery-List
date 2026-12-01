import { useState } from 'react'

/**
 * After checking off something with no known aisle, ask where it was so the
 * list can sort it next time. Never blocks: ignore it and it goes away.
 */
export function AislePrompt({
  itemName,
  store,
  recent,
  onSave,
  onSkip,
}: {
  itemName: string
  store: string
  /** Aisles you've been picking things up from, offered as one-tap answers. */
  recent: string[]
  onSave: (aisle: string) => void
  onSkip: () => void
}) {
  const [aisle, setAisle] = useState('')
  return (
    <form
      className="aisle-prompt"
      role="dialog"
      aria-label={`Aisle for ${itemName}`}
      onSubmit={(e) => {
        e.preventDefault()
        if (aisle.trim()) onSave(aisle.trim())
      }}
    >
      <div className="aisle-prompt-q">
        Which aisle was <strong>{itemName}</strong> in at {store}?
      </div>
      {recent.length > 0 && (
        <div className="aisle-prompt-recent">
          {recent.map((a) => (
            <button key={a} type="button" className="chip" onClick={() => onSave(a)}>
              {/^[A-Z]?\d/i.test(a) ? `Aisle ${a}` : a}
            </button>
          ))}
        </div>
      )}
      <div className="row">
        <input
          id="aisle-prompt-input"
          value={aisle}
          onChange={(e) => setAisle(e.target.value)}
          placeholder="Aisle (e.g. 7)"
          aria-label="Aisle"
          inputMode="text"
          enterKeyHint="done"
        />
        <button type="submit" className="btn primary" disabled={!aisle.trim()}>
          Save
        </button>
        <button type="button" className="btn" onClick={onSkip}>
          Skip
        </button>
      </div>
    </form>
  )
}
