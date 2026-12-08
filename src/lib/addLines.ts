/**
 * Plan adding recipe or shopping lines to a list, the way the paste sheet
 * does: parse each line, match it to what the list knows, skip what's already
 * on the list and move back what's in the cart. Pure, so the app, the
 * add-items script and the Claude connector all decide the same way.
 */
import type { LearnedItem } from '../types'
import { matchLine, parseLine, type Matched } from './ingredients'
import { buildIndex } from './suggest'
import { itemKey } from './text'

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
}

export function planAdd(
  lines: string[],
  items: ExistingItem[],
  learned: Partial<LearnedItem>[],
  opts: { onlyAt?: string } = {},
): AddPlan {
  const index = buildIndex(learned as LearnedItem[], '')
  const plan: AddPlan = { add: [], moveBack: [], alreadyOn: [] }
  const seen = new Set<string>()
  for (const line of lines) {
    const parsed = parseLine(line)
    if (!parsed) continue
    const m = matchLine(index, parsed)
    const k = itemKey(m.name)
    if (!k || seen.has(k)) continue
    seen.add(k)
    const existing = items.find((i) => itemKey(i.name) === k)
    if (existing && !existing.checked) plan.alreadyOn.push(existing.name)
    else if (existing) plan.moveBack.push({ id: existing.id, name: existing.name, quantity: m.quantity || existing.quantity || '' })
    else plan.add.push({ ...m, store: opts.onlyAt || m.store || '' })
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
  if (!plan.add.length && !plan.moveBack.length) out.unshift(`Nothing new for ${listName}.`)
  return out.join('\n')
}
