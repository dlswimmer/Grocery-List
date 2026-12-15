/**
 * Demo backend: keeps everything in this browser (localStorage) so the UI can
 * be tried with no Firebase project. Used only by `npm run build:demo`.
 */
import type { GroceryList, Item, LearnedItem, PantryItem, Receipt, Recipe } from '../types'
import { itemKey } from '../lib/text'

export const DEMO_UID = 'demo-you'
export const DEMO_EMAIL = 'you@example.com'
const PARTNER_UID = 'demo-partner'
const PARTNER_NAME = 'David'

interface State {
  lists: GroceryList[]
  items: Record<string, Item[]>
  catalog: Record<string, Record<string, LearnedItem>>
  receipts?: Record<string, Record<string, Receipt>>
  recipes?: Record<string, Record<string, Recipe>>
  pantry?: Record<string, Record<string, PantryItem>>
}

const KEY = 'grocery-demo-v7'
const id = () => Math.random().toString(36).slice(2, 10)

const PRICES: Record<string, Record<string, number>> = {
  'milk': { costco: 3.29, walmart: 3.48, 'king soopers': 3.79 },
  'eggs': { costco: 4.99, walmart: 3.97, 'king soopers': 4.49 },
  'coffee': { costco: 15.99, walmart: 9.98, 'king soopers': 10.99 },
  'bananas': { costco: 1.99, walmart: 1.32, 'king soopers': 1.49 },
  'paper towels': { costco: 23.99 },
  'rotisserie chicken': { costco: 4.99 },
}

const DAY = 24 * 60 * 60 * 1000
const daysAgo = (d: number) => Date.now() - d * DAY
/** Days ago each was bought, so "due again" and history have something to show. */
const HISTORY: Record<string, number[]> = {
  milk: [29, 22, 15, 8],
  eggs: [26, 19, 12, 5],
  butter: [45, 30, 16],
  coffee: [33, 19, 5],
  'greek yogurt': [24, 17, 10],
  'paper towels': [70, 38, 6],
}

function seed(): State {
  const listId = 'demo-groceries'
  let n = 0
  const mk = (name: string, category: string, store = '', quantity = '', note = ''): Item => ({
    id: id(), name, category, store, aisle: '', quantity, note, checked: false,
    // Alternate who added what, so the "from David" labels show up.
    ...(n++ % 2 ? { addedBy: DEMO_UID, addedByName: 'You' } : { addedBy: PARTNER_UID, addedByName: PARTNER_NAME }),
    price: null, barcode: null,
  })
  const items = [
    mk('Bananas', 'Produce'),
    mk('Avocados', 'Produce', '', '3'),
    mk('Milk', 'Dairy & Eggs', '', '2'),
    mk('Eggs', 'Dairy & Eggs'),
    mk('Sourdough bread', 'Bakery', '', '', 'Sliced'),
    mk('Coffee', 'Beverages', '', '', 'Dark roast'),
    mk('Paper towels', 'Paper & Plastic', 'Costco'),
    mk('Rotisserie chicken', 'Deli', 'Costco'),
    mk('Frozen berries', 'Frozen'),
    mk('Birthday card', 'Other', 'Walmart'),
  ]
  const learned: Record<string, LearnedItem> = {}
  for (const [key, name, category, store, aisles, count] of [
    ['milk', 'Milk', 'Dairy & Eggs', '', { costco: '12', walmart: 'A20', 'king soopers': '14' }, 9],
    ['eggs', 'Eggs', 'Dairy & Eggs', '', { costco: '12', walmart: 'A21', 'king soopers': '14' }, 7],
    ['coffee', 'Coffee', 'Beverages', '', { costco: '7', walmart: 'A9', 'king soopers': '6' }, 4],
    ['bananas', 'Bananas', 'Produce', '', { costco: '1', walmart: 'Produce', 'king soopers': '1' }, 8],
    ['paper towels', 'Paper towels', 'Paper & Plastic', 'Costco', { costco: '18' }, 3],
    ['rotisserie chicken', 'Rotisserie chicken', 'Deli', 'Costco', { costco: 'Back' }, 3],
    ['greek yogurt', 'Greek yogurt', 'Dairy & Eggs', '', { costco: '12', 'king soopers': '14' }, 5],
    ['tortilla chips', 'Tortilla chips', 'Snacks', '', { costco: '9', walmart: 'A6' }, 4],
    ['birthday card', 'Birthday card', 'Other', 'Walmart', { walmart: 'Front' }, 1],
    ['butter', 'Butter', 'Dairy & Eggs', '', { costco: '12', walmart: 'A20', 'king soopers': '14' }, 6],
    ['strawberries', 'Strawberries', 'Produce', '', { costco: '1', 'king soopers': '1' }, 5],
    ['olive oil', 'Olive oil', 'Condiments & Sauces', '', { costco: '9', 'king soopers': '8' }, 3],
    ['dish soap', 'Dish soap', 'Household & Cleaning', '', { costco: '20', walmart: 'B4' }, 3],
    ['ice cream', 'Ice cream', 'Frozen', '', { costco: '15', walmart: 'F2', 'king soopers': '18' }, 4],
  ] as const) {
    learned[itemKey(name)] = {
      key: itemKey(name), name, category, store, aisles: { ...aisles }, prices: PRICES[key], useCount: count,
      ...(HISTORY[key] ? { boughtAt: HISTORY[key].map(daysAgo), lastBoughtStore: 'Costco' } : {}),
    }
  }
  return {
    lists: [
      {
        id: listId, name: 'Groceries', stores: ['Costco', 'Walmart', 'King Soopers'], ownerId: DEMO_UID,
        memberEmails: [DEMO_EMAIL, 'david@example.com'],
      },
    ],
    items: { [listId]: items },
    catalog: { [listId]: learned },
    recipes: {
      [listId]: {
        tacos: {
          id: 'tacos', name: 'Chicken tacos', url: '', addedBy: PARTNER_UID, usedAt: daysAgo(9),
          ingredients: ['1 lb chicken breasts', '8 small flour tortillas', '1 cup shredded cheddar cheese', '1 avocado', '1/2 cup salsa', '1 lime', 'Fresh cilantro'],
        },
      },
    },
    pantry: {
      [listId]: Object.fromEntries(
        (
          [
            ['Spinach', 'Produce', '', -1],
            ['Greek yogurt', 'Dairy & Eggs', '2', 1],
            ['Chicken thighs', 'Meat & Seafood', '2 lb', 2],
            ['Cheddar cheese', 'Dairy & Eggs', '', 20],
            ['Butter', 'Dairy & Eggs', '', 25],
            ['Rice', 'Pasta, Rice & Grains', '', null],
          ] as [string, string, string, number | null][]
        ).map(([name, category, quantity, days], i) => {
          const d = new Date()
          d.setDate(d.getDate() + (days ?? 0))
          const expires = days === null ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
          const pid = `p${i}`
          return [pid, { id: pid, name, category, quantity, expires, addedBy: PARTNER_UID, addedAt: daysAgo(3) }]
        }),
      ),
    },
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as State
  } catch {
    /* storage blocked */
  }
  return seed()
}

let state = load()
const listeners = new Set<() => void>()

export function getState() {
  return state
}

export function update(fn: (s: State) => void) {
  const next: State = JSON.parse(JSON.stringify(state))
  fn(next)
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* storage blocked: demo still works for this visit */
  }
  listeners.forEach((l) => l())
}

export function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function reset() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
  state = seed()
  listeners.forEach((l) => l())
}

export const newId = id

/**
 * Pretend David adds something from his phone a few seconds after the demo
 * opens, to show what live sync feels like. The real app does this for real.
 */
function simulatePartner() {
  const listId = 'demo-groceries'
  const add = (name: string, category: string) => {
    const items = state.items[listId]
    if (!items || items.some((i) => i.name === name && !i.checked)) return
    update((s) => {
      s.items[listId] = (s.items[listId] ?? []).filter((i) => i.name !== name)
      s.items[listId].push({
        id: id(), name, category, store: '', aisle: '', quantity: '', note: '', checked: false,
        addedBy: PARTNER_UID, addedByName: PARTNER_NAME, price: null, barcode: null,
      })
    })
  }
  setTimeout(() => add('Ice cream', 'Frozen'), 9000)
  setTimeout(() => add('Limes', 'Produce'), 40000)
}
if (typeof window !== 'undefined') simulatePartner()
