#!/usr/bin/env node
/**
 * Print every grocery list (and its items) as Markdown, read-only.
 *
 * Used so an assistant (or you) can read the lists from a terminal. It uses a
 * Google Cloud service account that should only have the
 * "Cloud Datastore Viewer" role, so it can read but never change anything.
 *
 * Credentials, first one found:
 *   FIREBASE_SERVICE_ACCOUNT       the service account key JSON itself
 *   GOOGLE_APPLICATION_CREDENTIALS path to the key file
 *   FIRESTORE_EMULATOR_HOST        talk to a local emulator instead (testing)
 *
 * Options:
 *   --list <name or id>   only this list
 *   --since <ISO time>    only items added or checked off since then
 *   --json                JSON instead of Markdown
 *   --log                 also print each list's trip log (since --since, else today)
 */
import { cert, initializeApp, applicationDefault } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const args = process.argv.slice(2)
const opt = (name) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? undefined : args[i + 1]
}
const listFilter = opt('list')?.toLowerCase()
const since = opt('since') ? new Date(opt('since')) : null
const asJson = args.includes('--json')
const withLog = args.includes('--log')

let credential
if (process.env.FIREBASE_SERVICE_ACCOUNT) {
  credential = cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))
} else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  credential = applicationDefault()
} else if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Set FIREBASE_SERVICE_ACCOUNT or GOOGLE_APPLICATION_CREDENTIALS (see README).')
  process.exit(1)
}
initializeApp({
  ...(credential ? { credential } : {}),
  projectId: process.env.FIREBASE_PROJECT_ID ?? process.env.GCLOUD_PROJECT,
})
const db = getFirestore()

const toDate = (t) => (t && typeof t.toDate === 'function' ? t.toDate() : null)

const listSnaps = await db.collection('lists').get()
const out = []
for (const l of listSnaps.docs) {
  const list = l.data()
  if (listFilter && l.id.toLowerCase() !== listFilter && !list.name?.toLowerCase().includes(listFilter)) continue
  const itemSnaps = await l.ref.collection('items').get()
  let items = itemSnaps.docs.map((d) => {
    const i = d.data()
    return {
      name: i.name,
      quantity: i.quantity || '',
      category: i.category || 'Other',
      store: i.store || '',
      aisle: i.aisle || '',
      note: i.note || '',
      checked: Boolean(i.checked),
      addedAt: toDate(i.createdAt)?.toISOString() ?? null,
      checkedAt: toDate(i.checkedAt)?.toISOString() ?? null,
    }
  })
  if (since) {
    items = items.filter((i) => [i.addedAt, i.checkedAt].some((t) => t && new Date(t) >= since))
  }
  items.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
  let log
  if (withLog) {
    const from = since ?? new Date(new Date().setHours(0, 0, 0, 0))
    const snap = await l.ref.collection('log').where('t', '>=', from.getTime()).orderBy('t').get()
    log = snap.docs.map((d) => {
      const { at: _at, ...e } = d.data()
      return { ...e, time: new Date(e.t).toISOString() }
    })
  }
  out.push({ id: l.id, name: list.name, stores: list.stores ?? [], members: list.memberEmails ?? [], items, ...(log ? { log } : {}) })
}

if (asJson) {
  console.log(JSON.stringify(out, null, 2))
} else {
  for (const list of out) {
    const open = list.items.filter((i) => !i.checked)
    const done = list.items.filter((i) => i.checked)
    console.log(`## ${list.name}`)
    if (list.stores.length) console.log(`Stores: ${list.stores.join(', ')}`)
    console.log(`Shared with: ${list.members.join(', ')}\n`)
    if (!open.length) console.log('_Nothing left to get._')
    let cat = ''
    for (const i of open) {
      if (i.category !== cat) console.log(`\n**${(cat = i.category)}**`)
      const bits = [i.store && `${i.store} only`, i.note].filter(Boolean).join(', ')
      console.log(`- [ ] ${i.quantity ? `${i.quantity} ` : ''}${i.name}${bits ? ` (${bits})` : ''}`)
    }
    if (done.length) {
      console.log(`\nIn the cart: ${done.map((i) => i.name).join(', ')}`)
    }
    if (list.log) {
      console.log(`\n### Trip log (${list.log.length})`)
      for (const { ev, t: _t, time, store, by: _by, ...rest } of list.log) {
        console.log(`- ${time.slice(11, 19)} ${store ? `@${store} ` : ''}${ev} ${JSON.stringify(rest)}`)
      }
    }
    console.log('')
  }
}
