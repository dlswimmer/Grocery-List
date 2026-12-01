import { describe, expect, it } from 'vitest'
import { learnedOrder, learnFromTrip, recordCheck, TRIP_GAP } from './walk'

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
