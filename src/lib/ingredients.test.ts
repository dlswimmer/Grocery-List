import { describe, expect, it } from 'vitest'
import { matchLine, parseLine, splitPasted } from './ingredients'
import { buildIndex, suggest } from './suggest'

describe('parseLine', () => {
  const cases: [string, string, string][] = [
    ['2 cups finely chopped onions, divided', '2 cups', 'Onions'],
    ['1 ½ lbs boneless skinless chicken breasts', '1 1/2 lbs', 'Boneless skinless chicken breasts'],
    ['- 3 cloves garlic, minced', '3 cloves', 'Garlic'],
    ['1 (15 oz) can black beans, drained', '1 can', 'Black beans'],
    ['Salt and pepper to taste', '', 'Salt and pepper'],
    ['2-3 ripe avocados', '2-3', 'Avocados'],
    ['1 tbsp olive oil', '1 tbsp', 'Olive oil'],
    ['▢ 1/2 cup sour cream (optional)', '1/2 cup', 'Sour cream'],
  ]
  for (const [line, quantity, name] of cases) {
    it(line, () => expect(parseLine(line)).toMatchObject({ quantity, name }))
  }
  it('skips water', () => expect(parseLine('1 cup warm water')).toBeNull())
})

describe('splitPasted', () => {
  it('splits lines', () => expect(splitPasted('milk\n\neggs\n')).toEqual(['milk', 'eggs']))
  it('splits commas on one line', () => expect(splitPasted('milk, eggs; bread')).toEqual(['milk', 'eggs', 'bread']))
})

describe('matchLine', () => {
  const index = buildIndex([], '')
  it('maps onto a known item by its ending', () => {
    const m = matchLine(index, parseLine('1 lb boneless skinless chicken breasts')!)
    expect(m).toMatchObject({ name: 'Chicken breasts', category: 'Meat & Seafood', known: true })
  })
  it('matches singular to the catalog plural', () => {
    expect(matchLine(index, parseLine('1 avocado')!)).toMatchObject({ name: 'Avocados', known: true })
  })
  it('keeps a cooking word when it names what to buy', () => {
    const m = matchLine(index, parseLine('1 (14 oz) can diced tomatoes')!)
    expect(m).toMatchObject({ name: 'Diced tomatoes', category: 'Canned & Jarred', known: true })
  })
  it('still drops it when the longer name is unknown', () => {
    expect(matchLine(index, parseLine('2 cups chopped onions')!)).toMatchObject({ name: 'Onions', category: 'Produce' })
  })
  it('files a can of a produce item as canned', () => {
    expect(matchLine(index, parseLine('1 can tomatoes')!)).toMatchObject({ category: 'Canned & Jarred' })
  })
  it('knows snack brands', () => {
    expect(matchLine(index, parseLine('Doritos')!)).toMatchObject({ category: 'Snacks' })
  })
  it('keeps unknown names with a guessed category', () => {
    expect(matchLine(index, parseLine('2 tbsp berbere')!)).toMatchObject({ name: 'Berbere', known: false })
  })
})

describe('typos', () => {
  it('suggests the right item for a misspelling', () => {
    expect(suggest(buildIndex([], ''), 'avacado').map((s) => s.name)).toContain('Avocados')
  })
})
