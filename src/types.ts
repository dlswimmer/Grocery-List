import type { Timestamp } from 'firebase/firestore'

/** lists/{listId} */
export interface GroceryList {
  id: string
  name: string
  /**
   * Stores you shop at for this list (e.g. Costco, Walmart). Each phone picks
   * which one it's shopping at; aisles are remembered per store.
   */
  stores: string[]
  /** Section (category) order per store, keyed like aisles. Missing = default order. */
  walkOrder?: Record<string, string[]>
  /** Learned from check-off order: section → score (lower = earlier), per store. */
  walkLearned?: Record<string, Record<string, number>>
  /** Kroger-family store (King Soopers) each store is linked to, keyed like aisles. */
  kroger?: Record<string, { locationId: string; name: string }>
  /** Who's shopping right now, by uid. Old entries are ignored (see SHOPPING_FRESH). */
  shopping?: Record<string, Shopper>
  ownerId: string
  /** Lowercased Google emails of everyone who can see and edit this list. */
  memberEmails: string[]
  createdAt?: Timestamp
}

export interface Shopper {
  name: string
  store: string
  /** Last check-off (ms since epoch). */
  at: number
}

export interface PricePoint {
  p: number
  at: number
}

/** lists/{listId}/items/{itemId} */
export interface Item {
  id: string
  name: string
  category: string
  /** Only buy at this store ("" = any store). */
  store: string
  /** Last aisle entered for this item (the per-store aisles live in the catalog). */
  aisle: string
  quantity: string
  note: string
  checked: boolean
  addedBy: string
  /** First name of whoever added it, shown to the other members. */
  addedByName?: string
  createdAt?: Timestamp
  checkedAt?: Timestamp | null
  /** Price per item, in dollars (optional). */
  price?: number | null
  /** UPC or store item number, read from a shelf-tag photo. */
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
  /** Store this item is usually bought at ("" = any). */
  store?: string
  /** When it was checked off (ms since epoch), for purchase history. */
  boughtAt?: number[]
  /** Store it was last checked off at. */
  lastBoughtStore?: string
  /** Last price paid per store, keyed like `aisles`. */
  prices?: Record<string, number>
  /** Every price seen per store, keyed like `aisles`: p = dollars, at = ms since epoch. */
  priceLog?: Record<string, PricePoint[]>
  /** UPC or store item number per store, from shelf-tag photos, keyed like `aisles`. */
  codes?: Record<string, string>
  /** Where it is in the walk through each store, learned from trips (0 = first, 1 = last), keyed like `aisles`. */
  walkPos?: Record<string, number>
  /** Same, but put there by hand. Wins over walkPos. */
  walkSet?: Record<string, number>
  useCount: number
  lastUsed?: Timestamp
  price?: number | null
  barcode?: string | null
}

/** lists/{listId}/receipts/{id}: a scanned receipt, for spend per store. */
export interface Receipt {
  id: string
  store: string
  /** When it was bought (ms since epoch). */
  date: number
  /** Amount paid, including tax (or the sum of the lines when the total wasn't readable). */
  total: number
  items: { name: string; price: number }[]
  scannedBy: string
}

/** lists/{listId}/recipes/{id}: a saved recipe, to put its ingredients on the list again. */
export interface Recipe {
  id: string
  name: string
  /** Where it came from, if it was read from a link. */
  url?: string
  /** Ingredient lines as written ("2 cups chopped onions"). */
  ingredients: string[]
  addedBy: string
  /** Last time its ingredients went on the list (ms since epoch). */
  usedAt?: number
}

/** lists/{listId}/pantry/{id}: something at home, and when it goes bad. */
export interface PantryItem {
  id: string
  name: string
  category: string
  quantity: string
  /** Use-by date as YYYY-MM-DD in the household's own time ("" = doesn't go bad / not set). */
  expires: string
  addedBy: string
  /** When it was put away (ms since epoch). */
  addedAt: number
}
