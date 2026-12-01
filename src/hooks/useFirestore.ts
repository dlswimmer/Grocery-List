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
import { catalogCol, itemsCol, listsCol } from '../lib/db'
import { normalizeEmail } from '../lib/text'
import type { GroceryList, Item, LearnedItem } from '../types'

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

export function useLearned(listId: string | null) {
  const [learned, setLearned] = useState<LearnedItem[]>([])
  useEffect(() => {
    setLearned([])
    if (!listId) return
    return listen(catalogCol(listId), (snap) =>
      setLearned(snap.docs.map((d) => ({ aisles: {}, useCount: 0, ...d.data(), key: d.id }) as LearnedItem)),
    )
  }, [listId])
  return learned
}
