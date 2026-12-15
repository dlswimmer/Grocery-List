import { useMemo, useSyncExternalStore } from 'react'
import type { GroceryList, Item, LearnedItem, PantryItem, Receipt, Recipe } from '../types'
import { getState, subscribe } from './store'

const EMPTY: never[] = []

export function useLists(email: string | null): { lists: GroceryList[] | null; error: string | null } {
  const lists = useSyncExternalStore(subscribe, () => getState().lists)
  return { lists: email ? lists : null, error: null }
}

export function useItems(listId: string | null): Item[] {
  return useSyncExternalStore(subscribe, () => (listId && getState().items[listId]) || EMPTY)
}

export function useLearned(listId: string | null): { learned: LearnedItem[]; loaded: boolean } {
  const catalog = useSyncExternalStore(subscribe, () => (listId && getState().catalog[listId]) || null)
  // Memoized on the catalog object so the list doesn't rebuild every render.
  return useMemo(() => ({ learned: catalog ? Object.values(catalog) : EMPTY, loaded: listId != null }), [catalog, listId])
}

export function useReceipts(listId: string | null): Receipt[] {
  const all = useSyncExternalStore(subscribe, () => (listId && getState().receipts?.[listId]) || null)
  return all ? Object.values(all).sort((a, b) => b.date - a.date) : EMPTY
}

/** The demo saves on the phone right away, so nothing is ever waiting. */
export function usePendingWrites(_listId: string | null): boolean {
  return false
}

export function useRecipes(listId: string | null): Recipe[] {
  const all = useSyncExternalStore(subscribe, () => (listId && getState().recipes?.[listId]) || null)
  return all ? Object.values(all).sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0)) : EMPTY
}

export function usePantry(listId: string | null): PantryItem[] {
  const all = useSyncExternalStore(subscribe, () => (listId && getState().pantry?.[listId]) || null)
  return all ? Object.values(all) : EMPTY
}
