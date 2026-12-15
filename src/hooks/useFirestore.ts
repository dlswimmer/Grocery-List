import { useEffect, useState } from 'react'
import {
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentData,
  type Query,
  type QuerySnapshot,
} from 'firebase/firestore'
import { catalogCol, itemsCol, listsCol, pantryCol, receiptsCol, recipesCol } from '../lib/db'
import { normalizeEmail } from '../lib/text'
import type { GroceryList, Item, LearnedItem, PantryItem, Receipt, Recipe } from '../types'

export function useLists(email: string | null) {
  const [lists, setLists] = useState<GroceryList[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!email) return
    const q = query(listsCol(), where('memberEmails', 'array-contains', normalizeEmail(email)))
    return onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => ({ id: d.id, stores: [] as string[], ...d.data() }) as GroceryList)
        docs.sort((a, b) => a.name.localeCompare(b.name))
        setLists(docs)
      },
      (e) => setError(e.message),
    )
  }, [email])
  return { lists, error }
}

/**
 * onSnapshot that resubscribes after an error. A brand-new list (still being
 * written) or one you were just added to can briefly fail the security rules,
 * and Firestore stops a listener for good after any error.
 */
function listen(q: Query<DocumentData>, onNext: (snap: QuerySnapshot<DocumentData>) => void) {
  let unsub = () => {}
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  let delay = 500
  const start = () => {
    unsub = onSnapshot(
      q,
      (snap) => {
        delay = 500
        onNext(snap)
      },
      () => {
        if (stopped) return
        timer = setTimeout(start, delay)
        delay = Math.min(delay * 2, 30_000)
      },
    )
  }
  start()
  return () => {
    stopped = true
    clearTimeout(timer)
    unsub()
  }
}

export function useItems(listId: string | null) {
  const [items, setItems] = useState<Item[]>([])
  useEffect(() => {
    setItems([])
    if (!listId) return
    return listen(query(itemsCol(listId), orderBy('name')), (snap) =>
      setItems(snap.docs.map((d) => ({ id: d.id, store: '', aisle: '', ...d.data() }) as Item)),
    )
  }, [listId])
  return items
}

/** Whether changes made on this phone to the list's items haven't reached the server yet. */
export function usePendingWrites(listId: string | null) {
  const [pending, setPending] = useState(false)
  useEffect(() => {
    setPending(false)
    if (!listId) return
    return onSnapshot(
      itemsCol(listId),
      { includeMetadataChanges: true },
      (snap) => setPending(snap.metadata.hasPendingWrites),
      () => undefined,
    )
  }, [listId])
  return pending
}

/**
 * The list's catalog of learned items, and whether it has loaded yet (the
 * items usually arrive first, so their aisles look unknown until it does).
 */
export function useLearned(listId: string | null) {
  const [state, setState] = useState<{ listId: string | null; learned: LearnedItem[] }>({ listId: null, learned: [] })
  useEffect(() => {
    if (!listId) return
    return listen(catalogCol(listId), (snap) =>
      setState({ listId, learned: snap.docs.map((d) => ({ aisles: {}, useCount: 0, ...d.data(), key: d.id }) as LearnedItem) }),
    )
  }, [listId])
  const loaded = listId != null && state.listId === listId
  return { learned: loaded ? state.learned : NO_LEARNED, loaded }
}
const NO_LEARNED: LearnedItem[] = []

/** Scanned receipts, newest first. Only listened to while shown. */
export function useReceipts(listId: string | null) {
  const [receipts, setReceipts] = useState<Receipt[]>([])
  useEffect(() => {
    setReceipts([])
    if (!listId) return
    return listen(query(receiptsCol(listId), orderBy('date', 'desc')), (snap) =>
      setReceipts(
        snap.docs.map((d) => {
          const r = d.data() as Partial<Receipt>
          return { ...r, items: r.items ?? [], id: d.id } as Receipt
        }),
      ),
    )
  }, [listId])
  return receipts
}

/** Saved recipes, most recently used first. */
export function useRecipes(listId: string | null) {
  const [recipes, setRecipes] = useState<Recipe[]>([])
  useEffect(() => {
    setRecipes([])
    if (!listId) return
    return listen(recipesCol(listId), (snap) =>
      setRecipes(
        snap.docs
          .map((d) => ({ name: '', ingredients: [], addedBy: '', ...d.data(), id: d.id }) as Recipe)
          .sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0)),
      ),
    )
  }, [listId])
  return recipes
}

/** What's at home (the pantry). */
export function usePantry(listId: string | null) {
  const [pantry, setPantry] = useState<PantryItem[]>([])
  useEffect(() => {
    setPantry([])
    if (!listId) return
    return listen(pantryCol(listId), (snap) =>
      setPantry(
        snap.docs.map(
          (d) => ({ name: '', category: '', quantity: '', expires: '', addedBy: '', addedAt: 0, ...d.data(), id: d.id }) as PantryItem,
        ),
      ),
    )
  }, [listId])
  return pantry
}
