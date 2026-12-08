import { describe, expect, it } from 'vitest'
import { describePlan, planAdd } from './addLines'

describe('planAdd', () => {
  const items = [
    { id: 'a', name: 'Milk', checked: false },
    { id: 'b', name: 'Eggs', checked: true, quantity: '12' },
  ]
  const learned = [{ key: 'cilantro', name: 'Cilantro', category: 'Produce', store: 'Costco', aisles: {}, useCount: 3 }]

  it('adds new items, skips ones on the list, moves cart items back', () => {
    const plan = planAdd(['milk', '2 eggs', '1 bunch fresh cilantro, chopped', 'tortillas', 'Tortillas'], items, learned)
    expect(plan.alreadyOn).toEqual(['Milk'])
    expect(plan.moveBack).toEqual([{ id: 'b', name: 'Eggs', quantity: '2' }])
    expect(plan.add.map((a) => [a.quantity, a.name, a.category, a.store, a.known])).toEqual([
      ['1 bunch', 'Cilantro', 'Produce', 'Costco', true],
      ['', 'Tortillas', 'Bakery', '', true],
    ])
  })

  it('applies an only-at store and skips water', () => {
    const plan = planAdd(['1 cup water', 'butter'], [], [], { onlyAt: 'Walmart' })
    expect(plan.add).toHaveLength(1)
    expect(plan.add[0].store).toBe('Walmart')
  })

  it('describes the result', () => {
    const plan = planAdd(['milk'], items, [])
    expect(describePlan('Home', plan)).toBe('Nothing new for Home.\n  Already on the list: Milk')
  })
})
