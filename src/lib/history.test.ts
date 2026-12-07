import { describe, expect, it } from 'vitest'
import { daysAgo, dueSuggestions, everyText, rhythm } from './history'

const DAY = 24 * 60 * 60 * 1000
const now = Date.UTC(2026, 11, 1)
const ago = (...days: number[]) => days.map((d) => now - d * DAY)

describe('rhythm', () => {
  it('is null with no history', () => expect(rhythm([], now)).toBeNull())
  it('needs three trips before guessing a rhythm', () =>
    expect(rhythm(ago(10, 3), now)).toEqual({ lastDays: 3, everyDays: null, due: false, times: 2 }))
  it('spots a weekly item that is due', () =>
    expect(rhythm(ago(22, 15, 8), now)).toEqual({ lastDays: 8, everyDays: 7, due: true, times: 3 }))
  it('is not due early', () => expect(rhythm(ago(16, 9, 2), now)?.due).toBe(false))
  it('counts same-day checks once', () =>
    expect(rhythm([...ago(15, 8), now - 8 * DAY + 60_000], now)?.everyDays).toBeNull())
})

describe('daysAgo', () => {
  it('reads naturally', () => {
    expect(daysAgo(0)).toBe('today')
    expect(daysAgo(1)).toBe('yesterday')
    expect(daysAgo(5)).toBe('5 days ago')
    expect(daysAgo(21)).toBe('3 weeks ago')
  })
})

describe('dueSuggestions', () => {
  const milk = { key: 'milk', name: 'Milk', boughtAt: ago(22, 15, 8) }
  const eggs = { key: 'eggs', name: 'Eggs', boughtAt: ago(20, 13, 6) } // not due yet
  const flour = { key: 'flour', name: 'Flour', boughtAt: ago(100, 93, 86) } // stopped buying it
  const none = new Set<string>()
  it('suggests what is due, and nothing else', () =>
    expect(dueSuggestions([milk, eggs, flour], none, {}, now)).toEqual([
      { key: 'milk', name: 'Milk', everyDays: 7, lastDays: 8 },
    ]))
  it('skips what is already on the list', () => expect(dueSuggestions([milk], new Set(['milk']), {}, now)).toEqual([]))
  it('"Not now" hides it for a round', () => {
    expect(dueSuggestions([milk], none, { milk: now - 2 * DAY }, now)).toEqual([])
    expect(dueSuggestions([milk], none, { milk: now - 6 * DAY }, now)).toEqual([])
    expect(dueSuggestions([milk], none, { milk: now - 7 * DAY - 1 }, now + 0)).toHaveLength(1)
  })
  it('a dismissal before the last purchase does not count', () =>
    expect(dueSuggestions([milk], none, { milk: now - 9 * DAY }, now)).toHaveLength(1))
  it('says how often in plain words', () => {
    expect(everyText(7)).toBe('every week')
    expect(everyText(14)).toBe('every 2 weeks')
    expect(everyText(10)).toBe('every 10 days')
  })
})
