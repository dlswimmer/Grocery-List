import type { Timestamp } from 'firebase/firestore'

/** lists/{listId} */
export interface GroceryList {
  id: string
  name: string
  /** Store this list is for (e.g. "Costco"). Aisles are remembered per store. */
  store: string
  ownerId: string
  /** Lowercased Google emails of everyone who can see and edit this list. */
  memberEmails: string[]
  createdAt?: Timestamp
}

/** lists/{listId}/items/{itemId} */
export interface Item {
  id: string
  name: string
  category: string
  /** Aisle in this list's store, e.g. "7" or "Back wall". Empty if unknown. */
  aisle: string
  quantity: string
  note: string
  checked: boolean
  addedBy: string
  createdAt?: Timestamp
  checkedAt?: Timestamp | null
  // Reserved for later features; not used by the UI yet.
  price?: number | null
  barcode?: string | null
}

/**
 * lists/{listId}/catalog/{key}: what this list has learned about an item,
 * shared by all members. Feeds autocomplete.
 */
export interface LearnedItem {
  key: string
  name: string
  category: string
  /** Aisle per store, keyed by lowercased store name ("_any" = list has no store). */
  aisles: Record<string, string>
  useCount: number
  lastUsed?: Timestamp
  price?: number | null
  barcode?: string | null
}
