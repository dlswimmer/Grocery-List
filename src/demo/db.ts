import type { GroceryList, Item } from '../types'
import { itemKey, normalizeEmail, storeKey } from '../lib/text'
import { newId, update } from './store'

export async function createList(name: string, store: string, uid: string, email: string) {
  const listId = newId()
  update((s) => {
    s.lists.push({ id: listId, name: name.trim() || 'Groceries', store: store.trim(), ownerId: uid, memberEmails: [normalizeEmail(email)] })
    s.items[listId] = []
    s.catalog[listId] = {}
  })
  return listId
}

export async function updateList(listId: string, data: Partial<Pick<GroceryList, 'name' | 'store'>>) {
  update((s) => Object.assign(s.lists.find((l) => l.id === listId)!, data))
}

export async function addMember(listId: string, email: string) {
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

function learn(listId: string, store: string, item: { name: string; category: string; aisle: string }, countUse: boolean) {
  const key = itemKey(item.name)
  if (!key) return
  update((s) => {
    const cat = (s.catalog[listId] ??= {})
    const prev = cat[key] ?? { key, name: item.name, category: item.category, aisles: {}, useCount: 0 }
    cat[key] = {
      ...prev,
      name: item.name.trim(),
      category: item.category,
      aisles: item.aisle.trim() ? { ...prev.aisles, [storeKey(store)]: item.aisle.trim() } : prev.aisles,
      useCount: prev.useCount + (countUse ? 1 : 0),
    }
  })
}

export function addItem(list: GroceryList, uid: string, item: { name: string; category: string; aisle: string; quantity: string }) {
  update((s) => {
    ;(s.items[list.id] ??= []).push({
      id: newId(), name: item.name.trim(), category: item.category, aisle: item.aisle.trim(),
      quantity: item.quantity.trim(), note: '', checked: false, addedBy: uid, price: null, barcode: null,
    })
  })
  learn(list.id, list.store, item, true)
}

function patch(listId: string, itemId: string, changes: Partial<Item>) {
  update((s) => {
    const it = s.items[listId]?.find((i) => i.id === itemId)
    if (it) Object.assign(it, changes)
  })
}

export function updateItem(list: GroceryList, item: Item, changes: Partial<Omit<Item, 'id'>>) {
  patch(list.id, item.id, changes)
  if ('category' in changes || 'aisle' in changes || 'name' in changes) {
    learn(list.id, list.store, { ...item, ...changes }, false)
  }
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
