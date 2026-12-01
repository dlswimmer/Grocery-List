/**
 * Demo backend: keeps everything in this browser (localStorage) so the UI can
 * be tried with no Firebase project. Used only by `npm run build:demo`.
 */
import type { GroceryList, Item, LearnedItem } from '../types'

export const DEMO_UID = 'demo-you'
export const DEMO_EMAIL = 'you@example.com'

interface State {
  lists: GroceryList[]
  items: Record<string, Item[]>
  catalog: Record<string, Record<string, LearnedItem>>
}

const KEY = 'grocery-demo-v1'
const id = () => Math.random().toString(36).slice(2, 10)

function seed(): State {
  const listId = 'demo-groceries'
  const mk = (name: string, category: string, aisle = '', quantity = '', note = ''): Item => ({
    id: id(), name, category, aisle, quantity, note, checked: false, addedBy: 'demo-partner',
    price: null, barcode: null,
  })
  const items = [
    mk('Bananas', 'Produce'),
    mk('Avocados', 'Produce', '', '3'),
    mk('Milk', 'Dairy & Eggs', '12', '2'),
    mk('Eggs', 'Dairy & Eggs', '12'),
    mk('Sourdough bread', 'Bakery', '', '', 'Sliced'),
    mk('Coffee', 'Beverages', '7', '', 'Dark roast'),
    mk('Paper towels', 'Paper & Plastic', '18'),
    mk('Frozen berries', 'Frozen'),
  ]
  const learned: Record<string, LearnedItem> = {}
  for (const [key, name, category, aisle, count] of [
    ['milk', 'Milk', 'Dairy & Eggs', '12', 9],
    ['eggs', 'Eggs', 'Dairy & Eggs', '12', 7],
    ['coffee', 'Coffee', 'Beverages', '7', 4],
    ['paper towels', 'Paper towels', 'Paper & Plastic', '18', 3],
    ['greek yogurt', 'Greek yogurt', 'Dairy & Eggs', '12', 5],
    ['tortilla chips', 'Tortilla chips', 'Snacks', '9', 4],
  ] as const) {
    learned[key] = { key, name, category, aisles: { costco: aisle }, useCount: count }
  }
  return {
    lists: [
      {
        id: listId, name: 'Groceries', store: 'Costco', ownerId: DEMO_UID,
        memberEmails: [DEMO_EMAIL, 'partner@example.com'],
      },
    ],
    items: { [listId]: items },
    catalog: { [listId]: learned },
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
