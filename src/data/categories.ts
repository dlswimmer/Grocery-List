/**
 * Store categories, in the order a typical grocery store is walked
 * (produce first, frozen near the end, household last). Items with no
 * aisle are sorted by this order.
 */
export const CATEGORIES = [
  'Produce',
  'Bakery',
  'Deli',
  'Meat & Seafood',
  'Dairy & Eggs',
  'Breakfast & Cereal',
  'Pasta, Rice & Grains',
  'Canned & Jarred',
  'Condiments & Sauces',
  'Baking & Spices',
  'International',
  'Snacks',
  'Beverages',
  'Frozen',
  'Household & Cleaning',
  'Paper & Plastic',
  'Personal Care',
  'Health & Pharmacy',
  'Baby',
  'Pet',
  'Other',
] as const

export type Category = (typeof CATEGORIES)[number] | string

export const DEFAULT_CATEGORY = 'Other'

export function categoryRank(category: string): number {
  const i = (CATEGORIES as readonly string[]).indexOf(category)
  return i === -1 ? CATEGORIES.length - 1 : i
}
