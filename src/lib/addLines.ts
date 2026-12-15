/**
 * Plan adding shopping lines to a list for Claude (the connector and the
 * add-items script): take off only the quantity and unit, keep the full name
 * with its brand and qualifiers ("Cento crushed San Marzano tomatoes"), find
 * the section from what the list and catalog know, skip what's already on the
 * list and move back what's in the cart.
 */
import type { LearnedItem } from '../types'
import { parseShoppingLine, type Matched } from './ingredients'
import { buildIndex, guessCategory, type Suggestion } from './suggest'
import { itemKey } from './text'

/** "1 can tomatoes" is canned, not fresh. */
function canned(quantity: string, category: string): string {
  return category === 'Produce' && /\b(cans?|jars?)$/i.test(quantity) ? 'Canned & Jarred' : category
}

/**
 * The known item a longer name is a kind of: the one with the most words that
 * all appear in the name, preferring one at the end of the name.
 * "Cento crushed San Marzano tomatoes" → Crushed tomatoes, "Barilla Protein+ pasta" → Protein pasta.
 */
export function coreItem(index: Suggestion[], name: string): Suggestion | null {
  const key = itemKey(name)
  const words = new Set(key.split(' '))
  let best: { s: Suggestion; n: number; tail: boolean } | null = null
  for (const s of index) {
    const k = itemKey(s.name)
    const ws = k.split(' ')
    if (!ws.every((w) => words.has(w))) continue
    const tail = key.endsWith(k)
    if (!best || ws.length > best.n || (ws.length === best.n && tail && !best.tail)) best = { s, n: ws.length, tail }
  }
  return best?.s ?? null
}

export interface ExistingItem {
  id: string
  name: string
  checked: boolean
  quantity?: string
}

export interface AddPlan {
  /** New items to create (store = "only at", already resolved). */
  add: Matched[]
  /** Items in the cart to put back on the list, with the new quantity if one was given. */
  moveBack: { id: string; name: string; quantity: string }[]
  /** Names already on the list, left alone. */
  alreadyOn: string[]
  /** Added anyway, but something like it is already on the list: [added, on the list]. */
  similar: [string, string][]
}

export function planAdd(
  lines: string[],
  items: ExistingItem[],
  learned: Partial<LearnedItem>[],
  opts: { onlyAt?: string } = {},
): AddPlan {
  const index = buildIndex(learned as LearnedItem[], '')
  const plan: AddPlan = { add: [], moveBack: [], alreadyOn: [], similar: [] }
  const seen = new Set<string>()
  for (const line of lines) {
    const parsed = parseShoppingLine(line)
    if (!parsed) continue
    const k = itemKey(parsed.name)
    if (!k || seen.has(k)) continue
    seen.add(k)
    const existing = items.find((i) => itemKey(i.name) === k)
    if (existing && !existing.checked) {
      plan.alreadyOn.push(existing.name)
      continue
    }
    if (existing) {
      plan.moveBack.push({ id: existing.id, name: existing.name, quantity: parsed.quantity || existing.quantity || '' })
      continue
    }
    const exact = index.find((s) => itemKey(s.name) === k)
    const core = exact ?? coreItem(index, parsed.name)
    const m: Matched = {
      original: parsed.original,
      quantity: parsed.quantity,
      name: exact ? exact.name : parsed.name,
      category: canned(parsed.quantity, core?.category ?? guessCategory(index, parsed.name)),
      aisle: '',
      store: opts.onlyAt || exact?.store || '',
      price: exact?.price ?? null,
      known: Boolean(exact),
    }
    plan.add.push(m)
    const like = core && !exact && items.find((i) => !i.checked && itemKey(i.name) === itemKey(core.name))
    if (like) plan.similar.push([m.name, like.name])
  }
  return plan
}

/** One-paragraph summary of a plan, for people (and Claude) to read. */
export function describePlan(listName: string, plan: AddPlan, done = true): string {
  const out: string[] = []
  if (plan.add.length) {
    out.push(`${done ? 'Added' : 'Would add'} to ${listName}:`)
    for (const a of plan.add) {
      const bits = [a.category, a.store && `${a.store} only`, !a.known && 'new item'].filter(Boolean).join(', ')
      out.push(`  + ${a.quantity ? `${a.quantity} ` : ''}${a.name} (${bits})`)
    }
  }
  for (const b of plan.moveBack) out.push(`  ↩ ${b.name} (back from the cart)`)
  if (plan.alreadyOn.length) out.push(`  Already on the list: ${plan.alreadyOn.join(', ')}`)
  for (const [added, on] of plan.similar) out.push(`  Note: added ${added}, but ${on} is already on the list. Remove one if they're the same thing.`)
  if (!plan.add.length && !plan.moveBack.length) out.unshift(`Nothing new for ${listName}.`)
  return out.join('\n')
}
