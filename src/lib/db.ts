import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  FieldPath,
  getDoc,
  getDocs,
  orderBy,
  query,
  where,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../firebase'
import type { GroceryList, Item, LearnedItem, PantryItem, Recipe } from '../types'
import { receiptId } from './receipt'
import { itemKey, normalizeEmail, storeKey } from './text'

export const listsCol = () => collection(db, 'lists')
export const itemsCol = (listId: string) => collection(db, 'lists', listId, 'items')
export const catalogCol = (listId: string) => collection(db, 'lists', listId, 'catalog')
export const receiptsCol = (listId: string) => collection(db, 'lists', listId, 'receipts')
export const recipesCol = (listId: string) => collection(db, 'lists', listId, 'recipes')
export const pantryCol = (listId: string) => collection(db, 'lists', listId, 'pantry')

export async function createList(name: string, stores: string[], uid: string, email: string) {
  const ref = await addDoc(listsCol(), {
    name: name.trim() || 'Groceries',
    stores: cleanStores(stores),
    ownerId: uid,
    memberEmails: [normalizeEmail(email)],
    createdAt: serverTimestamp(),
  })
  return ref.id
}

export function cleanStores(stores: string[]): string[] {
  const seen = new Set<string>()
  return stores
    .map((s) => s.trim())
    .filter((s) => s && !seen.has(storeKey(s)) && seen.add(storeKey(s)))
    .slice(0, 20)
}

export function updateList(listId: string, data: Partial<Pick<GroceryList, 'name' | 'stores'>>) {
  return updateDoc(doc(db, 'lists', listId), data.stores ? { ...data, stores: cleanStores(data.stores) } : data)
}

/** Atomic, so two quick adds (or two phones) don't overwrite each other. */
export function addStore(list: GroceryList, store: string) {
  const name = store.trim()
  if (!name || list.stores.some((s) => storeKey(s) === storeKey(name))) return Promise.resolve()
  return updateDoc(doc(db, 'lists', list.id), { stores: arrayUnion(name) })
}

export function removeStore(listId: string, store: string) {
  return updateDoc(doc(db, 'lists', listId), { stores: arrayRemove(store) })
}

export function setWalkOrder(listId: string, store: string, order: string[]) {
  return updateDoc(doc(db, 'lists', listId), new FieldPath('walkOrder', storeKey(store)), order)
}

/** Save learned walking-order scores for some sections at a store. */
export function saveWalkLearned(listId: string, store: string, scores: Record<string, number>) {
  const pairs = Object.entries(scores).flatMap(([section, score]) => [
    new FieldPath('walkLearned', storeKey(store), section),
    score,
  ])
  if (!pairs.length) return Promise.resolve()
  const [first, value, ...rest] = pairs
  return updateDoc(doc(db, 'lists', listId), first as FieldPath, value, ...rest)
}

/**
 * Save where items are in the walk through a store: learned from a trip
 * (walkPos) or moved by hand (walkSet).
 */
export async function saveItemPlaces(
  listId: string,
  store: string,
  places: { name: string; category: string; pos: number }[],
  field: 'walkPos' | 'walkSet',
) {
  if (!places.length) return
  const batch = writeBatch(db)
  for (const { name, category, pos } of places) {
    const key = itemKey(name)
    // Name and category too, in case it isn't in the catalog yet (autocomplete reads them).
    if (key) batch.set(doc(catalogCol(listId), key), { key, name: name.trim(), category, [field]: { [storeKey(store)]: pos } }, { merge: true })
  }
  await batch.commit()
}

/** Forget hand-placed items at a store, so their learned places are used again. */
export async function clearItemPlaces(listId: string, store: string, names: string[]) {
  if (!names.length) return
  const batch = writeBatch(db)
  for (const name of names) {
    const key = itemKey(name)
    if (key) batch.set(doc(catalogCol(listId), key), { walkSet: { [storeKey(store)]: deleteField() } }, { merge: true })
  }
  await batch.commit()
}

/** Tell the others on the list you're shopping at a store now (null = done). */
export function setShopping(listId: string, uid: string, shopper: { name: string; store: string } | null) {
  return updateDoc(
    doc(db, 'lists', listId),
    new FieldPath('shopping', uid),
    shopper ? { ...shopper, at: Date.now() } : deleteField(),
  ).catch(() => undefined)
}

/** Forget a manual walking order, so the learned one is used again. */
export function clearWalkOrder(listId: string, store: string) {
  return updateDoc(doc(db, 'lists', listId), new FieldPath('walkOrder', storeKey(store)), deleteField())
}

export function setKrogerStore(
  listId: string,
  store: string,
  kroger: { locationId: string; name: string } | null,
) {
  return updateDoc(doc(db, 'lists', listId), new FieldPath('kroger', storeKey(store)), kroger ?? deleteField())
}

/**
 * A step-by-step record of shopping on this list (what was checked off where,
 * what photos read and which item they matched, aisles set), so a trip can be
 * looked back on. Members can read it; it's never edited.
 */
export function logTrip(listId: string, uid: string, store: string, ev: string, data: Record<string, unknown> = {}) {
  void addDoc(collection(db, 'lists', listId, 'log'), {
    ev,
    store,
    by: uid,
    t: Date.now(),
    at: serverTimestamp(),
    ...JSON.parse(JSON.stringify(data)),
  }).catch(() => undefined)
}

/** Trip log entries since `sinceMs`, oldest first. */
export async function readTripLog(listId: string, sinceMs: number): Promise<Record<string, unknown>[]> {
  const snap = await getDocs(
    query(collection(db, 'lists', listId, 'log'), where('t', '>=', sinceMs), orderBy('t', 'asc')),
  )
  return snap.docs.map((d) => d.data())
}

/** Add a price seen for an item at a store to its price history. */
export function logPrice(listId: string, store: string, name: string, price: number | null | undefined) {
  const key = itemKey(name)
  if (!key || !store || typeof price !== 'number') return
  void setDoc(
    doc(catalogCol(listId), key),
    { key, name: name.trim(), priceLog: { [storeKey(store)]: arrayUnion({ p: price, at: Date.now() }) } },
    { merge: true },
  )
}

/** Save an aisle (and price, if none yet) found for an item at a store. */
export function learnAisle(listId: string, store: string, name: string, aisle: string, price: number | null) {
  const key = itemKey(name)
  if (!key || !aisle) return
  void setDoc(
    doc(catalogCol(listId), key),
    {
      key,
      name,
      aisles: { [storeKey(store)]: aisle },
      ...(price != null ? { prices: { [storeKey(store)]: price } } : {}),
    },
    { merge: true },
  )
  logPrice(listId, store, name, price)
}

/** Let someone use the app (start their own lists), without sharing a list. */
export async function inviteToApp(email: string, by: string) {
  // If they were already invited this write is refused (invites can't be
  // changed), which is fine: they're in either way.
  await setDoc(doc(db, 'allowedUsers', normalizeEmail(email)), {
    invitedBy: normalizeEmail(by),
    invitedAt: serverTimestamp(),
  }).catch(() => undefined)
}

/**
 * Save your own Claude API key for reading photos. Only the server can read it
 * back (see firestore.rules), so the app can't show it again.
 */
export function saveMyClaudeKey(uid: string, key: string) {
  return setDoc(doc(db, 'userKeys', uid), { key: key.trim(), updatedAt: serverTimestamp() })
}

export function removeMyClaudeKey(uid: string) {
  return deleteDoc(doc(db, 'userKeys', uid))
}

/** Share a list. This also invites them to the app, so they can start lists of their own. */
export async function addMember(listId: string, email: string, by: string) {
  const who = normalizeEmail(email)
  await inviteToApp(who, by)
  return updateDoc(doc(db, 'lists', listId), { memberEmails: arrayUnion(who) })
}

/** Whether you can invite new people to the app: you were added by hand in the console. */
export async function isAdmin(email: string): Promise<boolean> {
  try {
    return (await getDoc(doc(db, 'allowedUsers', normalizeEmail(email)))).data()?.invitedBy === 'admin'
  } catch {
    return false
  }
}

/** Whether this email has been invited to the app. You can only check your own. */
export async function isInvited(email: string): Promise<boolean> {
  try {
    return (await getDoc(doc(db, 'allowedUsers', normalizeEmail(email)))).exists()
  } catch {
    return false
  }
}

export function removeMember(listId: string, email: string) {
  return updateDoc(doc(db, 'lists', listId), { memberEmails: arrayRemove(normalizeEmail(email)) })
}

export function deleteList(listId: string) {
  // Items in the subcollection are left behind but are unreadable once the
  // list document is gone (rules check the parent list).
  return deleteDoc(doc(db, 'lists', listId))
}

export interface ItemFacts {
  name: string
  category: string
  /** Aisle at `atStore`. */
  aisle: string
  /** Only-at store for the item ("" = any). */
  store: string
  /** Price at `atStore`, if known. */
  price?: number | null
  /** Note for the new item, e.g. the brand from a photo. */
  note?: string
  /** UPC or item number at `atStore`, from a photo. */
  barcode?: string | null
}

/**
 * Remember an item's category, usual store, and aisle at the store being
 * shopped, so autocomplete fills them in next time.
 */
function learn(listId: string, atStore: string, item: ItemFacts, countUse: boolean) {
  const key = itemKey(item.name)
  if (!key) return Promise.resolve()
  return setDoc(
    doc(catalogCol(listId), key),
    {
      key,
      name: item.name.trim(),
      category: item.category,
      store: item.store.trim(),
      ...(item.aisle.trim() ? { aisles: { [storeKey(atStore)]: item.aisle.trim() } } : {}),
      ...(atStore && typeof item.price === 'number' ? { prices: { [storeKey(atStore)]: item.price } } : {}),
      ...(atStore && item.barcode ? { codes: { [storeKey(atStore)]: item.barcode } } : {}),
      ...(countUse ? { useCount: increment(1), lastUsed: serverTimestamp() } : {}),
    },
    { merge: true },
  )
}

export function addItem(
  list: GroceryList,
  user: { uid: string; name: string },
  atStore: string,
  item: ItemFacts & { quantity: string },
): string {
  const data: Omit<Item, 'id'> = {
    name: item.name.trim(),
    category: item.category,
    store: item.store.trim(),
    aisle: item.aisle.trim(),
    quantity: item.quantity.trim(),
    note: (item.note ?? '').trim(),
    checked: false,
    addedBy: user.uid,
    addedByName: user.name,
    price: item.price ?? null,
    barcode: item.barcode || null,
  }
  // Don't await: with the offline cache these resolve only once the server
  // acknowledges, but the UI updates immediately from the local write.
  const ref = doc(itemsCol(list.id))
  void setDoc(ref, { ...data, createdAt: serverTimestamp(), checkedAt: null })
  void learn(list.id, atStore, item, true)
  return ref.id
}

export function updateItem(list: GroceryList, atStore: string, item: Item, changes: Partial<Omit<Item, 'id'>>) {
  void updateDoc(doc(itemsCol(list.id), item.id), changes)
  if (['category', 'aisle', 'name', 'store', 'price', 'barcode'].some((k) => k in changes)) {
    const next = { ...item, ...changes }
    // Aisles and prices only mean something at a specific store.
    void learn(list.id, atStore, { ...next, aisle: atStore ? next.aisle : '', price: atStore ? next.price : null }, false)
  }
  if ('price' in changes) logPrice(list.id, atStore, changes.name ?? item.name, changes.price)
}

/** Remember that this was bought, for history and "due again" reminders. */
export function recordPurchase(listId: string, name: string, store: string) {
  const key = itemKey(name)
  if (!key) return
  void setDoc(
    doc(catalogCol(listId), key),
    { boughtAt: arrayUnion(Date.now()), lastBoughtStore: store },
    { merge: true },
  )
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

export interface ReceiptSave {
  store: string
  /** When it was bought (ms since epoch). */
  date: number
  total: number
  /** price = for one item. */
  lines: { name: string; category: string; price: number }[]
}

/**
 * Save the prices from a scanned receipt at a store: each item's latest price
 * and price history, prices on the list, and the receipt itself for spend.
 */
export async function saveReceipt(listId: string, uid: string, items: Item[], learned: LearnedItem[], r: ReceiptSave) {
  const sk = storeKey(r.store)
  const known = new Set(learned.map((l) => l.key))
  const batch = writeBatch(db)
  for (const line of r.lines) {
    const key = itemKey(line.name)
    if (!key) continue
    batch.set(
      doc(catalogCol(listId), key),
      {
        key,
        ...(known.has(key) ? {} : { name: line.name.trim(), category: line.category }),
        prices: { [sk]: line.price },
        priceLog: { [sk]: arrayUnion({ p: line.price, at: r.date }) },
      },
      { merge: true },
    )
    for (const i of items.filter((i) => itemKey(i.name) === key && typeof i.price === 'number' && i.price !== line.price)) {
      batch.update(doc(itemsCol(listId), i.id), { price: line.price })
    }
  }
  batch.set(doc(receiptsCol(listId), receiptId(r.store, r.date, r.total)), {
    store: r.store,
    date: r.date,
    total: r.total,
    items: r.lines.map((l) => ({ name: l.name.trim(), price: l.price })),
    scannedBy: uid,
    createdAt: serverTimestamp(),
  })
  await batch.commit()
}

export function deleteReceipt(listId: string, id: string) {
  return deleteDoc(doc(receiptsCol(listId), id))
}

/** Save a recipe (a new one, or changes to `id`). Returns its id. */
export async function saveRecipe(listId: string, uid: string, r: Pick<Recipe, 'name' | 'url' | 'ingredients'>, id?: string) {
  const data = { name: r.name.trim().slice(0, 120), url: r.url ?? '', ingredients: r.ingredients.slice(0, 80), usedAt: Date.now() }
  if (id) {
    await updateDoc(doc(db, 'lists', listId, 'recipes', id), data)
    return id
  }
  return (await addDoc(recipesCol(listId), { ...data, addedBy: uid })).id
}

export function recipeUsed(listId: string, id: string) {
  return updateDoc(doc(db, 'lists', listId, 'recipes', id), { usedAt: Date.now() })
}

export function deleteRecipe(listId: string, id: string) {
  return deleteDoc(doc(db, 'lists', listId, 'recipes', id))
}

export type PantryNew = Pick<PantryItem, 'name' | 'category' | 'quantity' | 'expires'>

/** Put things away in the pantry. Returns the new ids (for Undo). */
export function addToPantry(listId: string, uid: string, rows: PantryNew[]): string[] {
  const batch = writeBatch(db)
  const ids: string[] = []
  for (const r of rows) {
    const ref = doc(pantryCol(listId))
    ids.push(ref.id)
    batch.set(ref, {
      name: r.name.trim().slice(0, 200),
      category: r.category,
      quantity: r.quantity.trim(),
      expires: r.expires,
      addedBy: uid,
      addedAt: Date.now(),
    })
  }
  void batch.commit().catch(() => undefined)
  return ids
}

export function updatePantryItem(listId: string, id: string, changes: Partial<PantryNew>) {
  void updateDoc(doc(pantryCol(listId), id), changes).catch(() => undefined)
}

/** Used up or tossed. */
export function removeFromPantry(listId: string, ids: string[]) {
  const batch = writeBatch(db)
  for (const id of ids) batch.delete(doc(pantryCol(listId), id))
  void batch.commit().catch(() => undefined)
}
