import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../firebase'
import type { GroceryList, Item } from '../types'
import { itemKey, normalizeEmail, storeKey } from './text'

export const listsCol = () => collection(db, 'lists')
export const itemsCol = (listId: string) => collection(db, 'lists', listId, 'items')
export const catalogCol = (listId: string) => collection(db, 'lists', listId, 'catalog')

export async function createList(name: string, store: string, uid: string, email: string) {
  const ref = await addDoc(listsCol(), {
    name: name.trim() || 'Groceries',
    store: store.trim(),
    ownerId: uid,
    memberEmails: [normalizeEmail(email)],
    createdAt: serverTimestamp(),
  })
  return ref.id
}

export function updateList(listId: string, data: Partial<Pick<GroceryList, 'name' | 'store'>>) {
  return updateDoc(doc(db, 'lists', listId), data)
}

export function addMember(listId: string, email: string) {
  return updateDoc(doc(db, 'lists', listId), { memberEmails: arrayUnion(normalizeEmail(email)) })
}

export function removeMember(listId: string, email: string) {
  return updateDoc(doc(db, 'lists', listId), { memberEmails: arrayRemove(normalizeEmail(email)) })
}

export function deleteList(listId: string) {
  // Items in the subcollection are left behind but are unreadable once the
  // list document is gone (rules check the parent list).
  return deleteDoc(doc(db, 'lists', listId))
}

/** Remember an item's category and aisle so autocomplete gets smarter. */
function learn(
  listId: string,
  store: string,
  item: { name: string; category: string; aisle: string },
  countUse: boolean,
) {
  const key = itemKey(item.name)
  if (!key) return Promise.resolve()
  return setDoc(
    doc(catalogCol(listId), key),
    {
      key,
      name: item.name.trim(),
      category: item.category,
      ...(item.aisle.trim() ? { aisles: { [storeKey(store)]: item.aisle.trim() } } : {}),
      ...(countUse ? { useCount: increment(1), lastUsed: serverTimestamp() } : {}),
    },
    { merge: true },
  )
}

export async function addItem(
  list: GroceryList,
  uid: string,
  item: { name: string; category: string; aisle: string; quantity: string },
) {
  const data: Omit<Item, 'id'> = {
    name: item.name.trim(),
    category: item.category,
    aisle: item.aisle.trim(),
    quantity: item.quantity.trim(),
    note: '',
    checked: false,
    addedBy: uid,
    price: null,
    barcode: null,
  }
  // Don't await: with the offline cache these resolve only once the server
  // acknowledges, but the UI updates immediately from the local write.
  void addDoc(itemsCol(list.id), { ...data, createdAt: serverTimestamp(), checkedAt: null })
  void learn(list.id, list.store, item, true)
}

export function updateItem(list: GroceryList, item: Item, changes: Partial<Omit<Item, 'id'>>) {
  void updateDoc(doc(itemsCol(list.id), item.id), changes)
  if ('category' in changes || 'aisle' in changes || 'name' in changes) {
    void learn(list.id, list.store, { ...item, ...changes }, false)
  }
}

export function setChecked(listId: string, itemId: string, checked: boolean) {
  void updateDoc(doc(itemsCol(listId), itemId), {
    checked,
    checkedAt: checked ? serverTimestamp() : null,
  })
}

export function deleteItem(listId: string, itemId: string) {
  void deleteDoc(doc(itemsCol(listId), itemId))
}

export async function clearChecked(listId: string, items: Item[]) {
  const batch = writeBatch(db)
  for (const i of items.filter((i) => i.checked)) batch.delete(doc(itemsCol(listId), i.id))
  await batch.commit()
}
