import { describe, expect, it } from 'vitest'
import { learnedOrder, learnFromTrip, learnItemsFromTrip, orderByPosition, placeMoved, recordCheck, TRIP_GAP } from './walk'

describe('recordCheck', () => {
  it('keeps first-seen order within a trip and starts a new trip after a gap', () => {
    let r = recordCheck(null, 'Produce', 0)
    r = recordCheck(r.trip, 'Dairy & Eggs', 1000)
    r = recordCheck(r.trip, 'Produce', 2000)
    expect(r.trip.sections).toEqual(['Produce', 'Dairy & Eggs'])
    expect(r.ended).toBeNull()
    const next = recordCheck(r.trip, 'Frozen', 2000 + TRIP_GAP + 1)
    expect(next.ended?.sections).toEqual(['Produce', 'Dairy & Eggs'])
    expect(next.trip.sections).toEqual(['Frozen'])
  })
})

describe('learnFromTrip', () => {
  it('learns positions and blends later trips in', () => {
    const first = learnFromTrip({}, ['Produce', 'Bakery', 'Frozen'])
    expect(first).toEqual({ Produce: 0, Bakery: 0.5, Frozen: 1 })
    expect(learnedOrder(first)).toEqual(['Produce', 'Bakery', 'Frozen'])
    // One odd trip nudges but doesn't flip the order.
    const second = { ...first, ...learnFromTrip(first, ['Frozen', 'Produce']) }
    expect(learnedOrder(second)).toEqual(['Produce', 'Bakery', 'Frozen'])
  })
  it('ignores one-section trips', () => expect(learnFromTrip({}, ['Produce'])).toEqual({}))
})

describe('item places', () => {
  it('keeps the default order when nothing is placed', () => {
    expect(orderByPosition(['a', 'b', 'c'], () => undefined).map((x) => x.item)).toEqual(['a', 'b', 'c'])
  })
  it('moves placed items and keeps unplaced ones after what they followed', () => {
    const places: Record<string, number> = { milk: 0.9, eggs: 0.1 }
    const order = orderByPosition(['bread', 'milk', 'yogurt', 'eggs', 'cheese'], (x) => places[x]).map((x) => x.item)
    // Bread stays just before milk, the placed item it came before.
    expect(order).toEqual(['eggs', 'cheese', 'bread', 'milk', 'yogurt'])
  })
  it('learns item places only from trips with a few items', () => {
    expect(learnItemsFromTrip({}, ['a', 'b', 'c'])).toEqual({})
    expect(learnItemsFromTrip({}, ['a', 'b', 'c', 'd'])).toEqual({ a: 0, b: 1 / 3, c: 2 / 3, d: 1 })
  })
  it('records items in the trip', () => {
    let r = recordCheck(null, 'Produce', 0, 'apple')
    r = recordCheck(r.trip, 'Produce', 10, 'banana')
    r = recordCheck(r.trip, 'Dairy', 20, 'apple')
    expect(r.trip.items).toEqual(['apple', 'banana'])
  })
  it('places moved items between their new neighbors', () => {
    const order = ['a', 'c', 'b', 'd']
    const keys = new Map([['a', 0], ['b', 0.5], ['c', 0.7], ['d', 1]])
    const set = placeMoved(order, keys, new Set(['c']))
    expect(set.get('c')).toBeGreaterThan(0)
    expect(set.get('c')).toBeLessThan(0.5)
    const re = orderByPosition(['a', 'b', 'c', 'd'], (x) => set.get(x) ?? keys.get(x)).map((x) => x.item)
    expect(re).toEqual(order)
  })
})
