import { describe, expect, it } from 'vitest'
import { describePlan, planAdd } from './addLines'
import { parseShoppingLine } from './ingredients'

describe('planAdd', () => {
  const items = [
    { id: 'a', name: 'Milk', checked: false },
    { id: 'b', name: 'Eggs', checked: true, quantity: '12' },
    { id: 'c', name: 'Butter', checked: false },
  ]
  const learned = [{ key: 'cilantro', name: 'Cilantro', category: 'Produce', store: 'Costco', aisles: {}, useCount: 3 }]

  it('adds new items, skips ones on the list, moves cart items back', () => {
    const plan = planAdd(['milk', '2 eggs', '1 bunch cilantro', 'tortillas', 'Tortillas'], items, learned)
    expect(plan.alreadyOn).toEqual(['Milk'])
    expect(plan.moveBack).toEqual([{ id: 'b', name: 'Eggs', quantity: '2' }])
    expect(plan.add.map((a) => [a.quantity, a.name, a.category, a.store, a.known])).toEqual([
      ['1 bunch', 'Cilantro', 'Produce', 'Costco', true],
      ['', 'Tortillas', 'Bakery', '', true],
    ])
  })

  it('keeps brands and qualifiers in the name, and finds the right section', () => {
    const plan = planAdd(
      [
        'nutritional yeast',
        'Cento crushed San Marzano tomatoes',
        '1 lb 99% lean ground beef',
        '2 cans no-salt-added black beans',
        'Barilla Protein+ pasta',
        'Kerrygold butter',
      ],
      items,
      [],
    )
    expect(plan.add.map((a) => [a.quantity, a.name, a.category])).toEqual([
      ['', 'Nutritional yeast', 'Condiments & Sauces'],
      ['', 'Cento crushed San Marzano tomatoes', 'Canned & Jarred'],
      ['1 lb', '99% lean ground beef', 'Meat & Seafood'],
      ['2 cans', 'No-salt-added black beans', 'Canned & Jarred'],
      ['', 'Barilla Protein+ pasta', 'Pasta, Rice & Grains'],
      ['', 'Kerrygold butter', 'Dairy & Eggs'],
    ])
    expect(plan.similar).toEqual([['Kerrygold butter', 'Butter']])
  })

  it('files canned produce under canned', () => {
    expect(planAdd(['1 can tomatoes'], [], []).add[0].category).toBe('Canned & Jarred')
  })

  it('applies an only-at store and skips water', () => {
    const plan = planAdd(['1 cup water', 'butter beans'], [], [], { onlyAt: 'Walmart' })
    expect(plan.add).toHaveLength(1)
    expect(plan.add[0].store).toBe('Walmart')
  })

  it('describes the result', () => {
    const plan = planAdd(['milk'], items, [])
    expect(describePlan('Home', plan)).toBe('Nothing new for Home.\n  Already on the list: Milk')
  })
})

describe('parseShoppingLine', () => {
  it('takes off only the quantity and unit', () => {
    expect(parseShoppingLine('- 2 cups fresh basil')).toMatchObject({ quantity: '2 cups', name: 'Fresh basil' })
    expect(parseShoppingLine('99% lean ground beef')).toMatchObject({ quantity: '', name: '99% lean ground beef' })
    expect(parseShoppingLine('1.5 lb chicken thighs')).toMatchObject({ quantity: '1.5 lb', name: 'Chicken thighs' })
  })
})
