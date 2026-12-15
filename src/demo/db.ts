import type { GroceryList, Item, LearnedItem, Recipe } from '../types'
import type { ItemFacts, PantryNew, ReceiptSave } from '../lib/db'
import { receiptId } from '../lib/receipt'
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

export function addItem(list: GroceryList, user: { uid: string; name: string }, atStore: string, item: ItemFacts & { quantity: string }): string {
  const id = newId()
  update((s) => {
    ;(s.items[list.id] ??= []).push({
      id, name: item.name.trim(), category: item.category, store: item.store.trim(),
      aisle: item.aisle.trim(), quantity: item.quantity.trim(), note: (item.note ?? '').trim(), checked: false, addedBy: user.uid, addedByName: user.name,
      price: item.price ?? null, barcode: item.barcode || null,
    })
  })
  learn(list.id, atStore, item, true)
  return id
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

export async function saveReceipt(listId: string, uid: string, _items: Item[], _learned: LearnedItem[], r: ReceiptSave) {
  const sk = storeKey(r.store)
  update((s) => {
    const cat = (s.catalog[listId] ??= {})
    for (const line of r.lines) {
      const key = itemKey(line.name)
      if (!key) continue
      const e = (cat[key] ??= { key, name: line.name.trim(), category: line.category, aisles: {}, useCount: 0 })
      e.prices = { ...e.prices, [sk]: line.price }
      e.priceLog = { ...e.priceLog, [sk]: [...(e.priceLog?.[sk] ?? []), { p: line.price, at: r.date }] }
      for (const i of s.items[listId] ?? []) if (itemKey(i.name) === key && typeof i.price === 'number') i.price = line.price
    }
    const id = receiptId(r.store, r.date, r.total)
    ;((s.receipts ??= {})[listId] ??= {})[id] = {
      id, store: r.store, date: r.date, total: r.total, scannedBy: uid,
      items: r.lines.map((l) => ({ name: l.name.trim(), price: l.price })),
    }
  })
}

export async function deleteReceipt(listId: string, id: string) {
  update((s) => {
    delete s.receipts?.[listId]?.[id]
  })
}

export function logTrip(_listId: string, _uid: string, _store: string, _ev: string, _data: Record<string, unknown> = {}) {}
export async function readTripLog(_listId: string, _sinceMs: number): Promise<Record<string, unknown>[]> {
  return []
}

export async function saveItemPlaces(
  listId: string,
  store: string,
  places: { name: string; category: string; pos: number }[],
  field: 'walkPos' | 'walkSet',
) {
  update((s) => {
    const cat = (s.catalog[listId] ??= {})
    for (const { name, category, pos } of places) {
      const key = itemKey(name)
      if (!key) continue
      const e = (cat[key] ??= { key, name: name.trim(), category, aisles: {}, useCount: 0 })
      e[field] = { ...e[field], [storeKey(store)]: pos }
    }
  })
}

export async function clearItemPlaces(listId: string, store: string, names: string[]) {
  update((s) => {
    for (const name of names) {
      const e = s.catalog[listId]?.[itemKey(name)]
      if (e?.walkSet) {
        const rest = { ...e.walkSet }
        delete rest[storeKey(store)]
        e.walkSet = rest
      }
    }
  })
}

/** The demo has one person, so nobody else sees this. */
export async function setShopping(_listId: string, _uid: string, _shopper: { name: string; store: string } | null) {}

export async function saveRecipe(listId: string, uid: string, r: Pick<Recipe, 'name' | 'url' | 'ingredients'>, id?: string) {
  const rid = id ?? newId()
  update((s) => {
    ;((s.recipes ??= {})[listId] ??= {})[rid] = {
      id: rid, name: r.name.trim(), url: r.url ?? '', ingredients: r.ingredients, addedBy: uid, usedAt: Date.now(),
    }
  })
  return rid
}
export function recipeUsed(listId: string, id: string) {
  update((s) => {
    const r = s.recipes?.[listId]?.[id]
    if (r) r.usedAt = Date.now()
  })
}
export function deleteRecipe(listId: string, id: string) {
  update((s) => {
    delete s.recipes?.[listId]?.[id]
  })
}

export function addToPantry(listId: string, uid: string, rows: PantryNew[]): string[] {
  const ids = rows.map(() => newId())
  update((s) => {
    const p = ((s.pantry ??= {})[listId] ??= {})
    rows.forEach((r, i) => {
      p[ids[i]] = { id: ids[i], name: r.name.trim(), category: r.category, quantity: r.quantity.trim(), expires: r.expires, addedBy: uid, addedAt: Date.now() }
    })
  })
  return ids
}
export function updatePantryItem(listId: string, id: string, changes: Partial<PantryNew>) {
  update((s) => {
    const p = s.pantry?.[listId]?.[id]
    if (p) Object.assign(p, changes)
  })
}
export function removeFromPantry(listId: string, ids: string[]) {
  update((s) => {
    for (const id of ids) delete s.pantry?.[listId]?.[id]
  })
}
