import type { GroceryList, Item } from '../types'
import type { ItemFacts } from '../lib/db'
import { itemKey, normalizeEmail, storeKey } from '../lib/text'
import { newId, update } from './store'

export function cleanStores(stores: string[]): string[] {
  const seen = new Set<string>()
  return stores
    .map((s) => s.trim())
    .filter((s) => s && !seen.has(storeKey(s)) && seen.add(storeKey(s)))
    .slice(0, 20)
}

export async function createList(name: string, stores: string[], uid: string, email: string) {
  const listId = newId()
  update((s) => {
    s.lists.push({ id: listId, name: name.trim() || 'Groceries', stores: cleanStores(stores), ownerId: uid, memberEmails: [normalizeEmail(email)] })
    s.items[listId] = []
    s.catalog[listId] = {}
  })
  return listId
}

export async function updateList(listId: string, data: Partial<Pick<GroceryList, 'name' | 'stores'>>) {
  update((s) => Object.assign(s.lists.find((l) => l.id === listId)!, data.stores ? { ...data, stores: cleanStores(data.stores) } : data))
}

export async function addStore(list: GroceryList, store: string) {
  update((s) => {
    const l = s.lists.find((x) => x.id === list.id)!
    l.stores = cleanStores([...l.stores, store])
  })
}

export async function removeStore(listId: string, store: string) {
  update((s) => {
    const l = s.lists.find((x) => x.id === listId)!
    l.stores = l.stores.filter((x) => x !== store)
  })
}

export async function setWalkOrder(listId: string, store: string, order: string[]) {
  update((s) => {
    const l = s.lists.find((x) => x.id === listId)!
    l.walkOrder = { ...l.walkOrder, [storeKey(store)]: order }
  })
}

export async function saveWalkLearned(listId: string, store: string, scores: Record<string, number>) {
  update((s) => {
    const l = s.lists.find((x) => x.id === listId)!
    const k = storeKey(store)
    l.walkLearned = { ...l.walkLearned, [k]: { ...l.walkLearned?.[k], ...scores } }
  })
}

export async function clearWalkOrder(listId: string, store: string) {
  update((s) => {
    const l = s.lists.find((x) => x.id === listId)!
    const rest = { ...l.walkOrder }
    delete rest[storeKey(store)]
    l.walkOrder = rest
  })
}

export async function setKrogerStore(
  listId: string,
  store: string,
  kroger: { locationId: string; name: string } | null,
) {
  update((s) => {
    const l = s.lists.find((x) => x.id === listId)!
    const next = { ...l.kroger }
    if (kroger) next[storeKey(store)] = kroger
    else delete next[storeKey(store)]
    l.kroger = next
  })
}

export function logPrice(listId: string, store: string, name: string, price: number | null | undefined) {
  const key = itemKey(name)
  if (!key || !store || typeof price !== 'number') return
  update((s) => {
    const e = s.catalog[listId]?.[key]
    if (!e) return
    const k = storeKey(store)
    e.priceLog = { ...e.priceLog, [k]: [...(e.priceLog?.[k] ?? []), { p: price, at: Date.now() }] }
  })
}

export function learnAisle(listId: string, store: string, name: string, aisle: string, price: number | null) {
  const key = itemKey(name)
  update((s) => {
    const e = s.catalog[listId]?.[key]
    if (!e) return
    e.aisles = { ...e.aisles, [storeKey(store)]: aisle }
    if (price != null) e.prices = { ...e.prices, [storeKey(store)]: price }
  })
  logPrice(listId, store, name, price)
}

export async function isInvited(_email: string): Promise<boolean> {
  return true
}

export async function inviteToApp(_email: string, _by: string) {}
export async function isAdmin(_email: string) {
  return false
}
export async function saveMyClaudeKey(_uid: string, _key: string) {}
export async function removeMyClaudeKey(_uid: string) {}

export async function addMember(listId: string, email: string, _by?: string) {
  update((s) => {
    const l = s.lists.find((x) => x.id === listId)!
    const e = normalizeEmail(email)
    if (!l.memberEmails.includes(e)) l.memberEmails.push(e)
  })
}

export async function removeMember(listId: string, email: string) {
  update((s) => {
    const l = s.lists.find((x) => x.id === listId)!
    l.memberEmails = l.memberEmails.filter((m) => m !== normalizeEmail(email))
    if (!l.memberEmails.length) s.lists = s.lists.filter((x) => x.id !== listId)
  })
}

export async function deleteList(listId: string) {
  update((s) => {
    s.lists = s.lists.filter((l) => l.id !== listId)
  })
}

function learn(listId: string, atStore: string, item: ItemFacts, countUse: boolean) {
  const key = itemKey(item.name)
  if (!key) return
  update((s) => {
    const cat = (s.catalog[listId] ??= {})
    const prev = cat[key] ?? { key, name: item.name, category: item.category, aisles: {}, useCount: 0 }
    cat[key] = {
      ...prev,
      name: item.name.trim(),
      category: item.category,
      store: item.store.trim(),
      aisles: item.aisle.trim() ? { ...prev.aisles, [storeKey(atStore)]: item.aisle.trim() } : prev.aisles,
      prices:
        atStore && typeof item.price === 'number'
          ? { ...prev.prices, [storeKey(atStore)]: item.price }
          : prev.prices,
      codes: atStore && item.barcode ? { ...prev.codes, [storeKey(atStore)]: item.barcode } : prev.codes,
      useCount: prev.useCount + (countUse ? 1 : 0),
    }
  })
}

export function addItem(list: GroceryList, user: { uid: string; name: string }, atStore: string, item: ItemFacts & { quantity: string }) {
  update((s) => {
    ;(s.items[list.id] ??= []).push({
      id: newId(), name: item.name.trim(), category: item.category, store: item.store.trim(),
      aisle: item.aisle.trim(), quantity: item.quantity.trim(), note: (item.note ?? '').trim(), checked: false, addedBy: user.uid, addedByName: user.name,
      price: item.price ?? null, barcode: item.barcode || null,
    })
  })
  learn(list.id, atStore, item, true)
}

function patch(listId: string, itemId: string, changes: Partial<Item>) {
  update((s) => {
    const it = s.items[listId]?.find((i) => i.id === itemId)
    if (it) Object.assign(it, changes)
  })
}

export function updateItem(list: GroceryList, atStore: string, item: Item, changes: Partial<Omit<Item, 'id'>>) {
  patch(list.id, item.id, changes)
  if (['category', 'aisle', 'name', 'store', 'price', 'barcode'].some((k) => k in changes)) {
    const next = { ...item, ...changes }
    learn(list.id, atStore, { ...next, aisle: atStore ? next.aisle : '', price: atStore ? next.price : null }, false)
  }
  if ('price' in changes) logPrice(list.id, atStore, changes.name ?? item.name, changes.price)
}

export function recordPurchase(listId: string, name: string, store: string) {
  const key = itemKey(name)
  update((s) => {
    const entry = s.catalog[listId]?.[key]
    if (entry) {
      entry.boughtAt = [...(entry.boughtAt ?? []), Date.now()]
      entry.lastBoughtStore = store
    }
  })
}

export function setChecked(listId: string, itemId: string, checked: boolean) {
  patch(listId, itemId, { checked })
}

export function deleteItem(listId: string, itemId: string) {
  update((s) => {
    s.items[listId] = (s.items[listId] ?? []).filter((i) => i.id !== itemId)
  })
}

export async function clearChecked(listId: string, _items: Item[]) {
  update((s) => {
    s.items[listId] = (s.items[listId] ?? []).filter((i) => !i.checked)
  })
}
