import { describe, expect, it } from 'vitest'
import { byExpiry, dayFromNow, isoDay, daysLeft, expiryText, justBought, shelfLife, stockedKeys, urgency, toUseSoon } from './pantry'

const DAY = 24 * 60 * 60 * 1000
// Noon local time, so adding days never crosses midnight by accident.
const now = new Date(2026, 11, 15, 12).getTime()
const day = (n: number) => isoDay(now + n * DAY)

describe('shelfLife', () => {
  it('knows common perishables by name', () => {
    expect(shelfLife('Milk', 'Dairy & Eggs')).toBe(7)
    expect(shelfLife('Strawberries', 'Produce')).toBe(5)
    expect(shelfLife('Ground beef', 'Meat & Seafood')).toBe(2)
    expect(shelfLife('Eggs', 'Dairy & Eggs')).toBe(28)
  })
  it('falls back to the section', () => expect(shelfLife('Kohlrabi', 'Produce')).toBe(7))
  it('skips things that keep', () => {
    expect(shelfLife('Paper towels', 'Paper & Plastic')).toBe(0)
    expect(shelfLife('Frozen peas', 'Frozen')).toBe(0)
    expect(shelfLife('Canned tomatoes', 'Produce')).toBe(0)
  })
})

describe('dates', () => {
  it('counts days left from today', () => {
    expect(daysLeft(day(0), now)).toBe(0)
    expect(daysLeft(day(3), now)).toBe(3)
    expect(daysLeft(day(-2), now)).toBe(-2)
    expect(daysLeft('', now)).toBeNull()
  })
  it('crosses month ends', () => expect(dayFromNow(20, now)).toBe('2027-01-04'))
  it('reads naturally', () => {
    expect(expiryText(day(0), now)).toBe('Use today')
    expect(expiryText(day(1), now)).toBe('Use by tomorrow')
    expect(expiryText(day(5), now)).toBe('Use within 5 days')
    expect(expiryText(day(-1), now)).toBe('Expired yesterday')
    expect(expiryText(day(-4), now)).toBe('Expired 4 days ago')
    expect(expiryText('', now)).toBe('')
  })
  it('flags what is close', () => {
    expect(urgency(day(-1), now)).toBe('gone')
    expect(urgency(day(2), now)).toBe('soon')
    expect(urgency(day(3), now)).toBe('ok')
    expect(urgency('', now)).toBe('none')
  })
})

describe('stock', () => {
  const pantry = [
    { name: 'Milk', expires: day(4) },
    { name: 'Spinach', expires: day(-1) },
    { name: 'Rice', expires: '' },
    { name: 'Yogurt', expires: day(1) },
  ]
  it('counts good and undated things as stocked, not expired ones', () =>
    expect([...stockedKeys(pantry, now)].sort()).toEqual(['milk', 'rice', 'yogurt']))
  it('lists what to use soon, soonest first', () =>
    expect(toUseSoon(pantry, now).map((p) => p.name)).toEqual(['Spinach', 'Yogurt']))
  it('sorts by date, undated last', () =>
    expect(byExpiry(pantry, now).map((p) => p.name)).toEqual(['Spinach', 'Yogurt', 'Milk', 'Rice']))
})

describe('justBought', () => {
  const learned = [
    { name: 'Paper towels', category: 'Paper & Plastic', boughtAt: [now - DAY] },
    { name: 'Milk', category: 'Dairy & Eggs', boughtAt: [now - 20 * DAY, now - 2 * 60 * 60 * 1000] },
    { name: 'Bread', category: 'Bakery', boughtAt: [now - 10 * DAY] },
    { name: 'Eggs', category: 'Dairy & Eggs', boughtAt: [now - DAY] },
    { name: 'Salmon', category: 'Meat & Seafood', boughtAt: [now - DAY] },
  ]
  it('offers recent purchases, perishables first, minus what was put away or skipped since', () => {
    const pantry = [{ name: 'Eggs', addedAt: now - 60_000 }]
    const got = justBought(learned, pantry, { salmon: now - 60_000 }, now)
    expect(got.map((l) => l.name)).toEqual(['Milk', 'Paper towels'])
  })
  it('offers it again when bought after it was put away', () => {
    const got = justBought(learned, [{ name: 'Eggs', addedAt: now - 5 * DAY }], {}, now)
    expect(got.map((l) => l.name)).toContain('Eggs')
  })
})
