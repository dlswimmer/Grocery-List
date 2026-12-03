import { describe, expect, it } from 'vitest'
import { daysAgo, rhythm } from './history'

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
