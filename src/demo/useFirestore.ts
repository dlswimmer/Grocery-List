import { useSyncExternalStore } from 'react'
import type { GroceryList, Item, LearnedItem, Receipt } from '../types'
import { getState, subscribe } from './store'

const EMPTY: never[] = []

export function useLists(email: string | null): { lists: GroceryList[] | null; error: string | null } {
  const lists = useSyncExternalStore(subscribe, () => getState().lists)
  return { lists: email ? lists : null, error: null }
}

export function useItems(listId: string | null): Item[] {
  return useSyncExternalStore(subscribe, () => (listId && getState().items[listId]) || EMPTY)
}

export function useLearned(listId: string | null): LearnedItem[] {
  const catalog = useSyncExternalStore(subscribe, () => (listId && getState().catalog[listId]) || null)
  return catalog ? Object.values(catalog) : EMPTY
}

export function useReceipts(listId: string | null): Receipt[] {
  const all = useSyncExternalStore(subscribe, () => (listId && getState().receipts?.[listId]) || null)
  return all ? Object.values(all).sort((a, b) => b.date - a.date) : EMPTY
}

/** The demo saves on the phone right away, so nothing is ever waiting. */
export function usePendingWrites(_listId: string | null): boolean {
  return false
}
