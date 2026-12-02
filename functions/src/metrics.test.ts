import { describe, expect, it } from 'vitest'
import { cleanCounts } from './metrics.js'

describe('cleanCounts', () => {
  it('keeps known events with positive whole counts', () => {
    expect(cleanCounts({ checked: 3, addTyped: 1.7, cleared: 0, editAisle: -2 })).toEqual({ checked: 3, addTyped: 1 })
  })
  it('drops unknown names and junk', () => {
    expect(cleanCounts({ listName: 5, addPhoto: 'x' })).toEqual({})
    expect(cleanCounts(null)).toEqual({})
  })
  it('caps a single report', () => {
    expect(cleanCounts({ checked: 10_000 })).toEqual({ checked: 500 })
  })
})

import { summarize } from './admin.js'

describe('summarize', () => {
  const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`)
  const events = days.map((_, i) => (i === 13 ? { addTyped: 2, addSuggested: 3, checked: 4 } : {}))
  it('counts active people per day and this week', () => {
    const r = summarize(
      days,
      events,
      [
        { uid: 'a', day: '2026-12-14', installed: true, version: 'v2' },
        { uid: 'a', day: '2026-12-13', installed: false, version: 'v1' },
        { uid: 'b', day: '2026-12-01', installed: false, version: 'v1' },
      ],
      [],
    )
    expect(r.byDay[13]).toEqual({ day: '2026-12-14', active: 1, added: 5, checked: 4, errors: 0 })
    expect(r.weekActive).toBe(1)
    expect(r.weekInstalled).toBe(1)
    expect(r.versions).toEqual([{ version: 'v2', people: 1 }])
    expect(r.events.addSuggested).toBe(3)
  })
  it('groups errors by message', () => {
    const r = summarize(
      days,
      events,
      [],
      [
        { day: '2026-12-14', message: 'boom', version: 'v1', at: 1 },
        { day: '2026-12-14', message: 'boom', version: 'v2', at: 2 },
      ],
    )
    expect(r.errors).toEqual([{ message: 'boom', count: 2, last: 2, version: 'v2' }])
    expect(r.byDay[13].errors).toBe(2)
  })
})
