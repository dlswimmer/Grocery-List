#!/usr/bin/env node
/**
 * Add items to a grocery list from a terminal, the same way the app's
 * "paste a list / recipe" sheet does. Made so Claude can put a recipe's
 * ingredients on the list when asked in chat.
 *
 *   npm run add-items -- "2 cups chopped onions" "chicken breasts" milk
 *   echo "eggs, butter, flour" | npm run add-items -- --stdin
 *   npm run add-items -- --dry-run "1 lb ground beef"
 *
 * Each line is read like a recipe line ("2 cups finely chopped onions" →
 * 2 cups Onions), matched to what the list already knows (name, category,
 * usual store), or given a guessed category. An item already on the list and
 * not checked off is skipped; one in the cart is moved back. Items show in the
 * app as added by "Claude".
 *
 * It only writes to a list whose owner (first member) is an app admin, so it
 * can't touch other people's lists.
 *
 * Credentials, first one found:
 *   FIREBASE_WRITER_SERVICE_ACCOUNT  key JSON of a service account with "Cloud Datastore User"
 *   FIREBASE_SERVICE_ACCOUNT         same, if that account was given write access
 *   FIRESTORE_EMULATOR_HOST          a local emulator (testing)
 *
 * Options:
 *   --list <name or id>  which list (needed only when more than one fits)
 *   --store <name>       mark every item "only at <store>"
 *   --note <text>        note on every new item (e.g. "for tacos")
 *   --stdin              read lines from standard input (one per line, or comma-separated)
 *   --dry-run            show what would happen, change nothing (works with read-only access)
 *   --json               print the result as JSON
 */
import { build } from 'esbuild'
import { cert, initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { fileURLToPath } from 'node:url'

const BY = 'claude'
const BY_NAME = 'Claude'

const args = process.argv.slice(2)
const VALUE_OPTS = ['list', 'store', 'note']
const opts = {}
const lines = []
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a.startsWith('--')) {
    const name = a.slice(2)
    if (VALUE_OPTS.includes(name)) opts[name] = args[++i]
    else opts[name] = true
  } else lines.push(a)
}
const dryRun = Boolean(opts['dry-run'])

// Reuse the app's own parsing and matching (TypeScript), bundled on the fly.
const src = (p) => fileURLToPath(new URL(`../src/lib/${p}`, import.meta.url))
const bundled = await build({
  stdin: {
    contents: `export * from ${JSON.stringify(src('ingredients.ts'))}
export * from ${JSON.stringify(src('suggest.ts'))}
export * from ${JSON.stringify(src('text.ts'))}`,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
})
const lib = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`)
const { buildIndex, itemKey, matchLine, parseLine, splitPasted } = lib

let input = lines
if (opts.stdin) {
  let text = ''
  for await (const chunk of process.stdin) text += chunk
  input = [...input, ...lib.splitPasted(text)]
} else if (input.length === 1) {
  input = splitPasted(input[0])
}
const parsed = input.map(parseLine).filter(Boolean)
if (!parsed.length) {
  console.error('Nothing to add. Give items as arguments, e.g. npm run add-items -- milk "2 lbs chicken"')
  process.exit(1)
}

const key = process.env.FIREBASE_WRITER_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT
if (!key && !process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Set FIREBASE_WRITER_SERVICE_ACCOUNT (see README).')
  process.exit(1)
}
initializeApp({
  ...(key ? { credential: cert(JSON.parse(key)) } : {}),
  projectId: process.env.FIREBASE_PROJECT_ID ?? process.env.GCLOUD_PROJECT,
})
const db = getFirestore()

// Lists owned by an app admin (allowedUsers doc with invitedBy "admin").
const admins = new Set(
  (await db.collection('allowedUsers').where('invitedBy', '==', 'admin').get()).docs.map((d) => d.id.toLowerCase()),
)
const lists = (await db.collection('lists').get()).docs.filter((d) => admins.has(d.data().memberEmails?.[0]))
const want = opts.list?.toLowerCase()
let fits = want
  ? lists.filter((d) => d.id.toLowerCase() === want || d.data().name?.toLowerCase() === want)
  : lists
if (want && !fits.length) fits = lists.filter((d) => d.data().name?.toLowerCase().includes(want))
if (fits.length !== 1) {
  console.error(
    fits.length ? 'More than one list fits; pick one with --list:' : 'No list fits. Lists you can add to:',
  )
  for (const d of fits.length ? fits : lists) console.error(`  ${d.id}  ${d.data().name}`)
  process.exit(1)
}
const listRef = fits[0].ref
const list = fits[0].data()

const [itemSnap, catalogSnap] = await Promise.all([listRef.collection('items').get(), listRef.collection('catalog').get()])
const items = itemSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
const index = buildIndex(catalogSnap.docs.map((d) => d.data()), '')

const onlyAt = opts.store ? list.stores?.find((s) => itemKey(s) === itemKey(opts.store)) ?? opts.store : ''
const note = typeof opts.note === 'string' ? opts.note.trim() : ''

const result = { list: list.name, added: [], movedBack: [], alreadyOn: [] }
const batch = db.batch()
const seen = new Set()
for (const p of parsed) {
  const m = matchLine(index, p)
  const k = itemKey(m.name)
  if (!k || seen.has(k)) continue
  seen.add(k)
  const store = onlyAt || m.store || ''
  const existing = items.find((i) => itemKey(i.name) === k)
  if (existing && !existing.checked) {
    result.alreadyOn.push(existing.name)
    continue
  }
  if (existing) {
    batch.update(listRef.collection('items').doc(existing.id), {
      checked: false,
      checkedAt: null,
      ...(m.quantity ? { quantity: m.quantity } : {}),
    })
    result.movedBack.push({ name: existing.name, quantity: m.quantity || existing.quantity || '' })
    continue
  }
  batch.set(listRef.collection('items').doc(), {
    name: m.name,
    category: m.category,
    store,
    aisle: '',
    quantity: m.quantity,
    note,
    checked: false,
    addedBy: BY,
    addedByName: BY_NAME,
    price: m.price ?? null,
    barcode: null,
    createdAt: FieldValue.serverTimestamp(),
    checkedAt: null,
  })
  // Same as the app: remember it for autocomplete.
  batch.set(
    listRef.collection('catalog').doc(k),
    { key: k, name: m.name, category: m.category, store, useCount: FieldValue.increment(1), lastUsed: FieldValue.serverTimestamp() },
    { merge: true },
  )
  result.added.push({ name: m.name, quantity: m.quantity, category: m.category, store, known: m.known })
}

if (!dryRun && (result.added.length || result.movedBack.length)) await batch.commit()

if (opts.json) {
  console.log(JSON.stringify({ ...result, dryRun }, null, 2))
} else {
  const verb = dryRun ? 'Would add' : 'Added'
  console.log(`${verb} to ${list.name}:`)
  for (const a of result.added) {
    console.log(`  + ${a.quantity ? `${a.quantity} ` : ''}${a.name} (${a.category}${a.store ? `, ${a.store} only` : ''}${a.known ? '' : ', new item'})`)
  }
  for (const b of result.movedBack) console.log(`  ↩ ${b.name} (back from the cart)`)
  if (result.alreadyOn.length) console.log(`  Already on the list: ${result.alreadyOn.join(', ')}`)
  if (!result.added.length && !result.movedBack.length) console.log('  Nothing new.')
}
