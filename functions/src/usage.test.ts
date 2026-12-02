import { describe, expect, it } from 'vitest'
import { lastDays, localDay } from './usage.js'

describe('days', () => {
  it('uses Colorado time', () => {
    // 3 AM UTC on Dec 2 is still Dec 1 in Denver.
    expect(localDay(new Date('2026-12-02T03:00:00Z'))).toBe('2026-12-01')
  })
  it('lists the last n days oldest first', () => {
    expect(lastDays(3, new Date('2026-12-02T18:00:00Z'))).toEqual(['2026-11-30', '2026-12-01', '2026-12-02'])
  })
})
