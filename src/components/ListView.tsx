import { useEffect, useMemo, useRef, useState } from 'react'
import { useItems, useLearned, usePantry, usePendingWrites, useRecipes } from '../hooks/useFirestore'
import { useWakeLock } from '../hooks/useWakeLock'
import {
  addItem,
  clearChecked,
  deleteItem,
  learnAisle,
  logPrice,
  logTrip,
  recordPurchase,
  saveReceipt,
  setChecked,
  setWalkOrder,
  clearWalkOrder,
  deleteRecipe,
  saveRecipe,
  saveWalkLearned,
  saveItemPlaces,
  clearItemPlaces,
  setShopping,
  updateItem,
  addToPantry,
  updatePantryItem,
  removeFromPantry,
} from '../lib/db'
import { krogerAisle, photoAvailable, readReceipt, readRecipe, readTag, serverAvailable, type ReceiptResult } from '../lib/server'
import { shrinkPhoto } from '../lib/photo'
import { sendHeadingOut } from '../lib/push'
import { groupItems, placeItems, sectionOf, type GroupMode } from '../lib/group'
import { estimateTotal, formatPrice } from '../lib/price'
import { buildIndex, guessCategory } from '../lib/suggest'
import { parseSpoken } from '../lib/voice'
import { count } from '../lib/metrics'
import { noteFor, photoName } from '../lib/photoMatch'
import { itemKey, storeKey, usableAisle } from '../lib/text'
import { recentlyMissed, rememberMiss } from '../lib/krogerMisses'
import { sameSection, sectionNumbers } from '../lib/departments'
import { DEFAULT_CATEGORY } from '../data/categories'
import type { GroceryList, Item, Recipe } from '../types'
import { AddItemBar, type NewItem } from './AddItemBar'
import { AislePrompt } from './AislePrompt'
import { BulkAddSheet } from './BulkAddSheet'
import { WalkOrderSheet } from './WalkOrderSheet'
import { HistorySheet } from './HistorySheet'
import { ReceiptSheet } from './ReceiptSheet'
import { SpendingSheet } from './SpendingSheet'
import { dueSuggestions, rhythm } from '../lib/history'
import { DueCard } from './DueCard'
import { RecipesSheet } from './RecipesSheet'
import { learnedOrder, learnFromTrip, learnItemsFromTrip, loadTrip, orderByPosition, recordCheck, saveTrip, type Trip } from '../lib/walk'
import { useOnline } from '../hooks/useOnline'
import { ShoppingNow } from './ShoppingNow'
import { shoppersNow } from '../lib/shopping'
import type { Matched } from '../lib/ingredients'
import { ConfirmButton } from './ConfirmButton'
import { EditItemSheet } from './EditItemSheet'
import { ItemRow } from './ItemRow'
import { StorePicker } from './StorePicker'
import { Usuals } from './Usuals'
import { UsualsSheet } from './UsualsSheet'
import { usualRows } from '../lib/usuals'
import { PantrySheet } from './PantrySheet'
import { MoreMenu } from './MoreMenu'
import { daysLeft, expiryText, stockedKeys, toUseSoon } from '../lib/pantry'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* private mode */
  }
}

export function ListView({
  list,
  uid,
  userName,
  onManageStores,
  menuOpen,
  onCloseMenu,
  onOpenLists,
  onSoonCount,
}: {
  list: GroceryList
  uid: string
  userName: string
  onManageStores: () => void
  /** The ☰ menu in the top bar is open. */
  menuOpen: boolean
  onCloseMenu: () => void
  /** Open "Your lists" (switch list, invite, what's new…). */
  onOpenLists: () => void
  /** How many pantry things to use soon, for the badge on the ☰ button. */
  onSoonCount: (n: number) => void
}) {
  const items = useItems(list.id)
  const { learned, loaded: learnedLoaded } = useLearned(list.id)
  const online = useOnline()
  const unsynced = usePendingWrites(list.id)
  // Ticks each minute so "shopping now" banners go away on their own.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])
  const shoppers = shoppersNow(list.shopping, uid, now)
  const [mode, setMode] = useState<GroupMode>(() => (read('groupMode') === 'category' ? 'category' : 'aisle'))
  // Which store this phone is shopping at. Per device, so two people can shop at different stores.
  const [store, setStore] = useState(() => read(`store:${list.id}`) ?? '')
  const [editing, setEditing] = useState<string | null>(null)
  const [showCart, setShowCart] = useState(false)
  const [showOther, setShowOther] = useState(false)
  const [toast, setToast] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null)
  // Deletes wait a few seconds so they can be undone.
  const [pendingDelete, setPendingDelete] = useState<Set<string>>(new Set())
  // Item just checked off whose aisle at this store we don't know yet.
  const [askAisle, setAskAisle] = useState<string | null>(null)
  const [bulkText, setBulkText] = useState<string | null>(null)
  // Set when the several-items sheet is open for a recipe (saved, or new).
  const [bulkRecipe, setBulkRecipe] = useState<{ id?: string; name: string; url?: string } | undefined>()
  const [showRecipes, setShowRecipes] = useState(false)
  const recipes = useRecipes(list.id)
  const pantry = usePantry(list.id)
  const [showPantry, setShowPantry] = useState(false)
  const [showUsuals, setShowUsuals] = useState(false)
  // Just-bought things you chose not to put away, per phone: item key → when.
  const [pantrySkipped, setPantrySkipped] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(read(`pantrySkip:${list.id}`) ?? '{}') as Record<string, number>
    } catch {
      return {}
    }
  })
  // "Not now" on a due suggestion, per phone: item key → when.
  const [dismissedDue, setDismissedDue] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(read(`dueHidden:${list.id}`) ?? '{}') as Record<string, number>
    } catch {
      return {}
    }
  })
  const [arranging, setArranging] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [showSpending, setShowSpending] = useState(false)
  // Receipt photos read so far (a long receipt can take a few), and what Claude read.
  const [receipt, setReceipt] = useState<{ photos: { data: string; mediaType: string }[]; result: ReceiptResult } | null>(null)
  const [scanning, setScanning] = useState(false)
  const receiptRef = useRef<HTMLInputElement>(null)
  // Stores this phone already sent "heading to" for, so it's one tap per trip.
  const [toldFor, setToldFor] = useState<string | null>(null)

  // If the store was removed from the list, fall back to "Any store".
  const current = list.stores.some((s) => storeKey(s) === storeKey(store)) ? store : ''
  useEffect(() => write(`store:${list.id}`, current), [list.id, current])
  // Picking a store means you're shopping: keep the screen on.
  useWakeLock(Boolean(current))

  const index = useMemo(() => buildIndex(learned, current), [learned, current])
  const log = (ev: string, data: Record<string, unknown> = {}) => logTrip(list.id, uid, current, ev, data)
  // Note store changes in the trip log (not the first load).
  const lastStore = useRef(current)
  useEffect(() => {
    if (lastStore.current === current) return
    lastStore.current = current
    logTrip(list.id, uid, current, 'store')
  }, [list.id, uid, current])
  const atStore = useMemo(() => {
    const m = new Map<string, { aisle?: string; price?: number }>()
    if (!current) return m
    const numbers = sectionNumbers(learned, current)
    for (const l of learned) {
      const aisle = l.aisles?.[storeKey(current)]
      m.set(itemKey(l.name), {
        aisle: aisle && l.category ? sameSection(aisle, l.category, numbers) : aisle,
        price: l.prices?.[storeKey(current)],
      })
    }
    return m
  }, [learned, current])

  // Aisle (and, if the item has none, price) shown depends on the store being shopped.
  const withAisle = (i: Item): Item => {
    const known = atStore.get(itemKey(i.name))
    return {
      ...i,
      aisle: usableAisle(known?.aisle),
      price: typeof i.price === 'number' ? i.price : (known?.price ?? null),
    }
  }
  const here = (i: Item) => !current || !i.store || storeKey(i.store) === storeKey(current)

  const live = items.filter((i) => !pendingDelete.has(i.id))
  const open = live.filter((i) => !i.checked)
  const visible = open.filter(here).map(withAisle)
  const elsewhere = open.filter((i) => !here(i))
  const done = live.filter((i) => i.checked)
  const left = estimateTotal(visible)
  const askItem = askAisle ? items.find((i) => i.id === askAisle) : undefined
  // Aisles of things already in the cart, most recent first: likely answers.
  const recentAisles = [
    ...new Set(
      done
        .slice()
        .reverse()
        .map((i) => withAisle(i).aisle)
        .filter(Boolean),
    ),
  ].slice(0, 4)

  // Learn this store's walking order from the order sections get checked off.
  const learnFrom = (trip: Trip) => {
    const changed = learnFromTrip(list.walkLearned?.[storeKey(current)] ?? {}, trip.sections)
    if (Object.keys(changed).length) void saveWalkLearned(list.id, current, changed)
    // Each item's own spot, so things in one section can sit in different places.
    const known = new Map(learned.map((l) => [itemKey(l.name), l]))
    const placed = learnItemsFromTrip(Object.fromEntries(places.learnedAt), trip.items ?? [])
    const rows = Object.entries(placed)
      .filter(([key]) => known.has(key))
      .map(([key, pos]) => ({ name: known.get(key)!.name, category: known.get(key)!.category, pos }))
    if (rows.length) void saveItemPlaces(list.id, current, rows, 'walkPos').catch(() => undefined)
  }
  const learnWalk = (section: string, name: string) => {
    const r = recordCheck(loadTrip(list.id, storeKey(current)), section, Date.now(), itemKey(name))
    if (r.ended) learnFrom(r.ended)
    saveTrip(list.id, storeKey(current), r.trip)
  }
  const endTrip = () => {
    if (!current) return
    const trip = loadTrip(list.id, storeKey(current))
    if (trip) learnFrom(trip)
    saveTrip(list.id, storeKey(current), null)
    void setShopping(list.id, uid, null)
  }
  // Tell the others on the list you're shopping, at most every few minutes.
  const toldShopping = useRef(0)
  const markShopping = () => {
    if (!current || list.memberEmails.length < 2) return
    const mine = list.shopping?.[uid]
    if (mine && storeKey(mine.store) === storeKey(current) && Date.now() - toldShopping.current < 3 * 60 * 1000) return
    toldShopping.current = Date.now()
    void setShopping(list.id, uid, { name: userName, store: current })
  }

  const toggle = (item: Item) => {
    setChecked(list.id, item.id, !item.checked)
    if (!item.checked) count('checked')
    log(item.checked ? 'uncheck' : 'check', {
      name: item.name,
      category: item.category,
      aisle: withAisle(item).aisle,
      section: sectionOf(withAisle(item), mode),
      left: open.length - (item.checked ? 0 : 1),
    })
    if (!item.checked) recordPurchase(list.id, item.name, current)
    if (!item.checked && current) {
      learnWalk(sectionOf(withAisle(item), mode), item.name)
      markShopping()
    }
    if (!item.checked && current && !withAisle(item).aisle) setAskAisle(item.id)
    else if (askAisle === item.id) setAskAisle(null)
  }
  const cart = estimateTotal(done.map(withAisle))
  const manualOrder = current ? list.walkOrder?.[storeKey(current)] : undefined
  const learnedSections = current ? learnedOrder(list.walkLearned?.[storeKey(current)]) : []
  const walkOrder = manualOrder
  // A walking order you set by hand wins; otherwise use the one learned from your trips.
  const learnedWalk = !manualOrder && learnedSections.length >= 2 ? learnedSections : undefined

  // At a store linked to King Soopers, look up aisles we don't know yet, a few at a time.
  const kroger = current ? list.kroger?.[storeKey(current)] : undefined
  const tried = useRef(new Set<string>())
  const itemsRef = useRef(items)
  itemsRef.current = items
  const missing = visible.filter((i) => !i.aisle).map((i) => `${i.name}\t${i.category}\t${i.barcode ?? ''}`)
  const missingKey = missing.join('|')
  useEffect(() => {
    // Wait for the learned aisles, or every item looks unknown for a moment.
    if (!kroger || !current || !learnedLoaded) return
    const todo = missingKey
      .split('|')
      .filter(Boolean)
      .map((entry) => entry.split('\t') as [string, string, string])
      .filter(([n]) => !tried.current.has(`${kroger.locationId}:${itemKey(n)}`) && !recentlyMissed(kroger.locationId, n))
      .slice(0, 8)
    if (!todo.length) return
    let cancelled = false
    void (async () => {
      let found = 0
      for (const [name, category, upc] of todo) {
        if (cancelled) return
        tried.current.add(`${kroger.locationId}:${itemKey(name)}`)
        try {
          const r = await krogerAisle(kroger.locationId, name, category, upc)
          logTrip(list.id, uid, current, 'kroger', { name, found: r?.aisle ?? null, product: r?.product ?? null })
          if (r?.aisle) {
            const knownPrice = atStore.get(itemKey(name))?.price
            learnAisle(list.id, current, name, r.aisle, knownPrice == null ? r.price : null)
            found++
          } else rememberMiss(kroger.locationId, name)
          // A name the app didn't know lands in Other; Kroger's product says where it really goes.
          const item = itemsRef.current.find((i) => itemKey(i.name) === itemKey(name))
          if (r?.category && item && category === DEFAULT_CATEGORY && item.category === DEFAULT_CATEGORY) {
            updateItem(list, current, item, { category: r.category })
          }
        } catch {
          return // offline or Kroger unavailable: try again next time the list opens
        }
      }
      if (found) flash(`Found ${found} aisle${found === 1 ? '' : 's'} at ${kroger.name}`)
    })()
    return () => {
      cancelled = true
    }
    // list and itemsRef are only read when a result comes back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kroger, current, missingKey, list.id, atStore, uid, learnedLoaded])
  // Each item's own spot at this store: put there by hand, else learned from trips.
  const places = useMemo(() => {
    const learnedAt = new Map<string, number>()
    const set = new Map<string, number>()
    if (current) {
      const sk = storeKey(current)
      for (const l of learned) {
        if (typeof l.walkPos?.[sk] === 'number') learnedAt.set(itemKey(l.name), l.walkPos[sk])
        if (typeof l.walkSet?.[sk] === 'number') set.set(itemKey(l.name), l.walkSet[sk])
      }
    }
    return { learnedAt, set }
  }, [learned, current])
  const placeOf = (i: Item) => places.set.get(itemKey(i.name)) ?? places.learnedAt.get(itemKey(i.name))
  const groups = useMemo(() => {
    const bySection = groupItems(visible, current ? mode : 'category', walkOrder, learnedWalk)
    return current ? placeItems(bySection, placeOf) : bySection
    // placeOf only reads `places`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, mode, current, walkOrder, learnedWalk, places])
  const editingItem = items.find((i) => i.id === editing)

  const flash = (text: string, action?: { label: string; run: () => void }, ms = 4000) => {
    setToast({ text, action })
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), ms)
  }

  const remove = (item: Item) => {
    setPendingDelete((s) => new Set(s).add(item.id))
    const timer = window.setTimeout(() => deleteItem(list.id, item.id), 4000)
    flash(`Deleted ${item.name}`, {
      label: 'Undo',
      run: () => {
        clearTimeout(timer)
        setPendingDelete((s) => {
          const next = new Set(s)
          next.delete(item.id)
          return next
        })
        setToast(null)
      },
    })
  }

  const onListKeys = useMemo(() => new Set(open.map((i) => itemKey(i.name))), [open])
  // Things at home and still good: suggestions leave these out.
  const stocked = useMemo(() => stockedKeys(pantry), [pantry])
  const soon = useMemo(() => toUseSoon(pantry), [pantry])
  useEffect(() => onSoonCount(soon.length), [soon.length, onSoonCount])
  const skipKeys = useMemo(() => new Set([...onListKeys, ...stocked]), [onListKeys, stocked])
  // Due again by purchase history, at the store being shopped (suggested, never added on its own).
  const due = useMemo(() => {
    const atThisStore = learned.filter((l) => !current || !l.store || storeKey(l.store) === storeKey(current))
    return dueSuggestions(atThisStore.map((l) => ({ ...l, key: itemKey(l.name) })), skipKeys, dismissedDue)
  }, [learned, skipKeys, dismissedDue, current])
  const usuals = useMemo(() => {
    const now = Date.now()
    const inCard = new Set(due.map((d) => d.key))
    return learned
      .map((l) => ({ ...l, due: rhythm(l.boughtAt, now)?.due ?? false }))
      .filter((l) => (l.due || (l.useCount ?? 0) >= 2) && !skipKeys.has(itemKey(l.name)) && !inCard.has(itemKey(l.name)))
      .filter((l) => !current || !l.store || storeKey(l.store) === storeKey(current))
      // Things you're about due to buy again come first.
      .sort((a, b) => Number(b.due) - Number(a.due) || (b.useCount ?? 0) - (a.useCount ?? 0))
      .slice(0, 12)
  }, [learned, skipKeys, current, due])

  // Everything for the Usuals sheet, including what's already on the list (marked).
  const allUsuals = useMemo(
    () => (showUsuals ? usualRows(learned, { store: current, onList: onListKeys, atHome: stocked }) : []),
    [showUsuals, learned, current, onListKeys, stocked],
  )

  const addLearned = (u: (typeof learned)[number], how: 'usual' | 'due' = 'usual') =>
    onAdd({
      name: u.name,
      category: u.category,
      store: u.store ?? '',
      aisle: current ? (u.aisles?.[storeKey(current)] ?? '') : '',
      price: current ? (u.prices?.[storeKey(current)] ?? null) : null,
      quantity: '',
    }, how)

  // Let people know when someone else adds something while they're looking.
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (seen.current === null) {
      if (items.length) seen.current = new Set(items.map((i) => i.id))
      return
    }
    const fresh = items.filter((i) => !seen.current!.has(i.id))
    fresh.forEach((i) => seen.current!.add(i.id))
    const theirs = fresh.filter((i) => i.addedBy !== uid)
    if (theirs.length) {
      const who = theirs[0].addedByName || 'Someone'
      flash(theirs.length === 1 ? `${who} just added ${theirs[0].name}` : `${who} just added ${theirs.length} items`)
    }
  }, [items, uid])


  const addMany = (rows: Matched[]) => {
    let added = 0
    let back = 0
    for (const r of rows) {
      const existing = items.find((i) => itemKey(i.name) === itemKey(r.name))
      if (existing && !existing.checked) continue
      if (existing) {
        setChecked(list.id, existing.id, false)
        if (r.quantity) updateItem(list, current, existing, { quantity: r.quantity })
        back++
      } else {
        addItem(list, { uid, name: userName }, current, { ...r })
        added++
      }
    }
    flash(`Added ${added} item${added === 1 ? '' : 's'}${back ? `, moved ${back} back from the cart` : ''}`)
  }

  /** Several things said ("milk, eggs and bread") or typed with commas: add each, with one Undo. */
  const addSeveral = (text: string, how: 'voice' | 'typed') => {
    const said = parseSpoken(text, index.map((s) => s.name))
    if (!said.length) {
      flash(`Didn't catch any items in "${text}". Try again.`)
      return
    }
    const added: { id: string; name: string }[] = []
    const back: Item[] = []
    const already: string[] = []
    for (const s of said) {
      const known = index.find((x) => itemKey(x.name) === itemKey(s.name))
      const existing = items.find((i) => itemKey(i.name) === itemKey(s.name))
      log('add', { how, name: s.name, category: known?.category, said: how === 'voice' ? text : undefined })
      if (how === 'voice') count('addVoice')
      else count('addTyped')
      if (existing && !existing.checked) {
        already.push(existing.name)
        continue
      }
      if (existing) {
        setChecked(list.id, existing.id, false)
        if (s.quantity && s.quantity !== existing.quantity) updateItem(list, current, existing, { quantity: s.quantity })
        back.push(existing)
        continue
      }
      const id = addItem(list, { uid, name: userName }, current, {
        name: s.name,
        category: known?.category ?? guessCategory(index, s.name),
        aisle: known?.aisle ?? '',
        store: known?.store ?? '',
        price: known?.price ?? null,
        quantity: s.quantity,
      })
      added.push({ id, name: s.name })
    }
    const names = [...added.map((a) => a.name), ...back.map((b) => b.name)]
    const parts = [names.length && `Added ${names.join(', ')}`, already.length && `${already.join(', ')} already on the list`]
    flash(
      parts.filter(Boolean).join(' · '),
      names.length
        ? {
            label: 'Undo',
            run: () => {
              added.forEach((a) => deleteItem(list.id, a.id))
              back.forEach((b) => setChecked(list.id, b.id, true))
              setToast(null)
            },
          }
        : undefined,
      7000,
    )
  }

  const onAdd = (n: NewItem, how: 'suggested' | 'typed' | 'photo' | 'usual' | 'due' | 'pantry' = 'typed') => {
    log('add', { how, name: n.name, category: n.category, aisle: n.aisle, onlyAt: n.store || undefined })
    const existing = items.find((i) => itemKey(i.name) === itemKey(n.name))
    if (existing && !existing.checked) {
      if (n.quantity && n.quantity !== existing.quantity) updateItem(list, current, existing, { quantity: n.quantity })
      flash(`${existing.name} is already on the list`)
      return
    }
    if (existing) {
      setChecked(list.id, existing.id, false)
      if (n.quantity !== existing.quantity) updateItem(list, current, existing, { quantity: n.quantity })
      flash(`Moved ${existing.name} back to the list`)
      return
    }
    addItem(list, { uid, name: userName }, current, n)
    const where = [n.aisle ? `aisle ${n.aisle}` : n.category, n.store && `${n.store} only`].filter(Boolean).join(', ')
    // Someone's in the store now: let them know it'll show up for them.
    const shopper = shoppers.find((s) => !n.store || storeKey(s.store) === storeKey(n.store))
    const home = pantry.find((p) => itemKey(p.name) === itemKey(n.name) && (daysLeft(p.expires) ?? 0) >= 0)
    const atHome = home ? ` · You have some at home${home.expires ? ` (${expiryText(home.expires).toLowerCase()})` : ''}` : ''
    flash(`Added ${n.name} to ${where}${shopper ? ` · ${shopper.name} will see it at ${shopper.store}` : ''}${atHome}`, {
      label: 'Change',
      run: () => editByName(n.name),
    })
  }

  const [reading, setReading] = useState(false)
  // Only show 📷 where a Claude key covers this list, so nobody is asked for one.
  const [canPhoto, setCanPhoto] = useState(false)
  useEffect(() => {
    if (!serverAvailable) return
    let live = true
    photoAvailable(list.id).then(
      (ok) => live && setCanPhoto(ok),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [list.id])
  /** Snap a shelf tag or product: add it with its price, brand in the note. */
  const addFromPhoto = async (photo: File) => {
    setReading(true)
    const started = Date.now()
    try {
      const { data, mediaType } = await shrinkPhoto(photo)
      const r = await readTag(data, mediaType, list.id)
      if (!r) {
        log('photo', { found: false, ms: Date.now() - started })
        flash("Couldn't find a product in that photo")
        return
      }
      // Closest match: the specific item ("Granny Smith Apples") before the general one ("Apples").
      const name = photoName(
        r,
        items.map((i) => ({ name: i.name, checked: i.checked })),
        index.map((s) => s.name),
      )
      const known = index.find((s) => itemKey(s.name) === itemKey(name))
      const existing = items.find((i) => itemKey(i.name) === itemKey(name))
      log('photo', {
        found: true,
        ms: Date.now() - started,
        tag: r,
        chose: name,
        matched: existing ? (existing.checked ? 'cart' : 'list') : known ? 'history' : 'new',
      })
      count('addPhoto')
      onAdd(
        {
          name,
          category: known?.category ?? r.category,
          aisle: known?.aisle ?? '',
          store: known?.store ?? '',
          price: r.price,
          quantity: '',
          note: noteFor(r.brand, name),
          barcode: r.code,
        },
        'photo',
      )
      if (existing) {
        const changes: Partial<Item> = {}
        if (r.price != null && r.price !== existing.price) changes.price = r.price
        const note = noteFor(r.brand, existing.name)
        if (note && !existing.note) changes.note = note
        if (r.code && r.code !== existing.barcode) changes.barcode = r.code
        if (Object.keys(changes).length) updateItem(list, current, existing, changes)
      } else {
        logPrice(list.id, current, name, r.price)
      }
    } catch (e) {
      console.error(e)
      log('photo', { found: false, error: e instanceof Error ? e.message : String(e) })
      flash(e instanceof Error && e.message ? e.message : "Couldn't read the photo")
    } finally {
      setReading(false)
    }
  }

  /** Read a receipt photo (with any earlier photos of the same receipt) and show what was found. */
  const scanReceipt = async (photo: File) => {
    const earlier = receipt?.photos ?? []
    setScanning(true)
    setToast({ text: 'Reading the receipt… this takes about half a minute' })
    try {
      const shrunk = await shrinkPhoto(photo, 2576)
      const photos = [...earlier, shrunk].slice(-3)
      // Names to match against: what's in the cart first, then the list, then everything learned.
      const names = [
        ...done.map((i) => i.name),
        ...open.map((i) => i.name),
        ...[...learned].sort((a, b) => (b.useCount ?? 0) - (a.useCount ?? 0)).map((l) => l.name),
      ]
      const unique = [...new Map(names.map((n) => [itemKey(n), n])).values()].slice(0, 400)
      const result = await readReceipt(photos, list.id, unique, list.stores)
      setToast(null)
      if (!result) {
        flash(earlier.length ? "Couldn't read that photo. The first part is still here." : "Couldn't find a receipt in that photo")
        return
      }
      setShowSpending(false)
      setReceipt({ photos, result })
    } catch (e) {
      console.error(e)
      flash(e instanceof Error && e.message ? e.message : "Couldn't read the receipt")
    } finally {
      setScanning(false)
    }
  }
  const pickReceiptPhoto = () => receiptRef.current?.click()

  const changeMode = (m: GroupMode) => {
    setMode(m)
    write('groupMode', m)
  }

  const editByName = (name: string) => {
    const it = items.find((i) => itemKey(i.name) === itemKey(name))
    if (it) setEditing(it.id)
    setToast(null)
  }

  const row = (item: Item, showAisle: boolean) => (
    <ItemRow
      key={item.id}
      item={item}
      showAisle={showAisle}
      showStore={!current || storeKey(item.store) !== storeKey(current)}
      addedBy={item.addedBy !== uid ? item.addedByName : undefined}
      onToggle={() => toggle(item)}
      onEdit={() => setEditing(item.id)}
    />
  )

  return (
    <>
      <AddItemBar
        index={index}
        items={items}
        onAdd={onAdd}
        onBulk={(t) => setBulkText(t)}
        onSeveral={addSeveral}
        onMessage={(m) => flash(m, undefined, 6000)}
        onPhoto={canPhoto && online ? (p) => void addFromPhoto(p) : undefined}
        reading={reading}
      />
      {!online ? (
        <p className="sync-note offline" role="status">
          📴 No signal. Keep adding and checking things off. It all syncs when you're back online.
        </p>
      ) : (
        unsynced && (
          <p className="sync-note muted small" role="status">
            Syncing…
          </p>
        )
      )}
      <ShoppingNow shoppers={shoppers} now={now} />
      <StorePicker stores={list.stores} current={current} onPick={setStore} onAdd={onManageStores} />
      <Usuals items={usuals} onAdd={addLearned} onAll={() => setShowUsuals(true)} />
      <DueCard
        items={due}
        onAdd={(d) => {
          const l = learned.find((x) => itemKey(x.name) === d.key)
          if (l) addLearned(l, 'due')
        }}
        onDismiss={(d) => {
          const next = { ...dismissedDue, [d.key]: Date.now() }
          setDismissedDue(next)
          write(`dueHidden:${list.id}`, JSON.stringify(next))
        }}
      />

      <div className="toolbar">
        <span className="muted small">
          {visible.length} to get{current ? ` at ${current}` : ''}
          {left.priced > 0 && ` · about ${formatPrice(left.total)}`}
        </span>
        {current && (
          <div className="toolbar-right">
            <button
              className="icon-btn small"
              onClick={() => setArranging(true)}
              aria-label={`Arrange sections for ${current}`}
              title="Arrange sections"
            >
              ⇅
            </button>
            <div className="segmented" role="group" aria-label="Group by">
              <button className={mode === 'aisle' ? 'on' : ''} onClick={() => changeMode('aisle')}>
                Aisle
              </button>
              <button className={mode === 'category' ? 'on' : ''} onClick={() => changeMode('category')}>
                Category
              </button>
            </div>
          </div>
        )}
      </div>

      {current && online && list.memberEmails.length > 1 && toldFor !== storeKey(current) && (
        <p className="heading-out">
          <button
            className="link small"
            onClick={() => {
              setToldFor(storeKey(current))
              toldShopping.current = Date.now()
              void setShopping(list.id, uid, { name: userName, store: current })
              sendHeadingOut(list.id, current).then(
                (n) =>
                  flash(
                    n
                      ? `Sent! ${n === 1 ? 'They' : 'Everyone'}'ll know you're heading to ${current}.`
                      : "Nobody on this list has notifications turned on yet (List settings → Notifications).",
                  ),
                (e: Error) => {
                  setToldFor(null)
                  flash(e.message.replace(/\s*\[\d+\]$/, '') || "Couldn't send that. Try again.")
                },
              )
            }}
          >
            🔔 Heading to {current}? Let the others know
          </button>
        </p>
      )}

      {visible.length === 0 && (
        <p className="empty muted">
          {open.length ? `Nothing else to get at ${current}.` : done.length ? 'All done! 🎉' : 'Nothing on the list yet. Start typing above.'}
        </p>
      )}

      {groups.map((g) => (
        <section key={g.key} className="group">
          <h2 className="group-title">{g.label}</h2>
          <ul className="items">{g.items.map((item) => row(item, mode === 'category'))}</ul>
        </section>
      ))}

      {elsewhere.length > 0 && (
        <section className="group">
          <button className="link" onClick={() => setShowOther((s) => !s)} aria-expanded={showOther}>
            {showOther ? '▾' : '▸'} For other stores ({elsewhere.length})
          </button>
          {showOther && <ul className="items">{elsewhere.map((item) => row(item, false))}</ul>}
        </section>
      )}

      {done.length > 0 && (
        <section className="group cart">
          <div className="cart-header">
            <button className="link" onClick={() => setShowCart((s) => !s)} aria-expanded={showCart}>
              {showCart ? '▾' : '▸'} In the cart ({done.length})
              {cart.priced > 0 && ` · ${formatPrice(cart.total)}`}
            </button>
            {canPhoto && online && (
              <button className="btn small" onClick={pickReceiptPhoto} disabled={scanning} title="Scan the receipt to save prices">
                {scanning ? 'Reading…' : '📷 Receipt'}
              </button>
            )}
            <ConfirmButton
              className="btn small"
              confirmLabel={`Clear ${done.length}?`}
              onConfirm={() => {
                endTrip()
                count('cleared')
                log('clear', { items: done.length })
                void clearChecked(list.id, items)
                flash('Cart cleared. Put things away to track when they go bad?', {
                  label: 'Pantry',
                  run: () => {
                    setToast(null)
                    setShowPantry(true)
                  },
                }, 7000)
              }}
            >
              Clear cart
            </ConfirmButton>
          </div>
          {showCart && <ul className="items">{done.map((item) => row(withAisle(item), false))}</ul>}
        </section>
      )}

      {menuOpen && (
        <MoreMenu
          onClose={onCloseMenu}
          entries={[
            { icon: '⭐', label: 'Usuals', hint: 'Everything you usually buy', run: () => setShowUsuals(true) },
            {
              icon: '🏠',
              label: 'Pantry',
              hint: soon.length ? `${soon.length} to use soon: ${soon.slice(0, 3).map((p) => p.name).join(', ')}` : "What's at home and when it goes bad",
              badge: soon.length,
              run: () => setShowPantry(true),
            },
            { icon: '🍳', label: 'Recipes', hint: 'Add a recipe\'s ingredients', run: () => setShowRecipes(true) },
            { icon: '🧾', label: 'Purchase history', run: () => setShowHistory(true) },
            { icon: '💲', label: 'Spending', run: () => setShowSpending(true) },
            ...(current
              ? [{ icon: '⇅', label: `Arrange sections at ${current}`, run: () => setArranging(true) }]
              : []),
            {
              icon: list.memberEmails.length > 1 ? '👥' : '⚙︎',
              label: 'List settings',
              hint: 'Stores, sharing, notifications',
              run: onManageStores,
            },
            { icon: '📋', label: 'Your lists', hint: 'Switch lists, what\'s new, feedback', run: onOpenLists },
          ]}
        />
      )}

      <input
        ref={receiptRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void scanReceipt(file)
        }}
      />

      {showSpending && (
        <SpendingSheet
          listId={list.id}
          stores={list.stores}
          learned={learned}
          onScan={canPhoto ? pickReceiptPhoto : undefined}
          onClose={() => setShowSpending(false)}
        />
      )}

      {receipt && (
        <ReceiptSheet
          key={receipt.photos.length}
          result={receipt.result}
          stores={list.stores}
          current={current}
          learned={learned}
          inCart={new Set(done.map((i) => itemKey(i.name)))}
          onMorePhotos={receipt.photos.length < 3 && !scanning ? pickReceiptPhoto : undefined}
          onSave={(r, ups) => {
            setReceipt(null)
            saveReceipt(list.id, uid, items, learned, r).then(
              () =>
                flash(
                  `Saved ${r.lines.length} price${r.lines.length === 1 ? '' : 's'} at ${r.store}` +
                    (ups ? ` · ${ups} went up` : ''),
                  { label: 'Spending', run: () => { setToast(null); setShowSpending(true) } },
                ),
              (e: Error) => flash(e.message || "Couldn't save the prices"),
            )
          }}
          onClose={() => setReceipt(null)}
        />
      )}

      {showHistory && (
        <HistorySheet
          learned={learned}
          onList={onListKeys}
          onAdd={addLearned}
          onClose={() => setShowHistory(false)}
        />
      )}

      {arranging && current && (
        <WalkOrderSheet
          store={current}
          order={walkOrder ?? []}
          learned={learnedSections}
          onSave={(order) => void setWalkOrder(list.id, current, order)}
          onUseLearned={manualOrder ? () => void clearWalkOrder(list.id, current) : undefined}
          items={orderByPosition(
            groupItems(visible, mode, walkOrder, learnedWalk).flatMap((g) => g.items),
            placeOf,
          ).map(({ item, key }) => ({
            id: item.id,
            name: item.name,
            category: item.category,
            key,
            pinned: places.set.has(itemKey(item.name)),
            placed: placeOf(item) !== undefined,
          }))}
          onSaveItems={(moved, others) => {
            const failed = () => flash("Couldn't save that order")
            void saveItemPlaces(list.id, current, moved, 'walkSet').catch(failed)
            void saveItemPlaces(list.id, current, others, 'walkPos').catch(failed)
          }}
          onResetItems={(names) => void clearItemPlaces(list.id, current, names).catch(() => undefined)}
          onClose={() => setArranging(false)}
        />
      )}

      {showPantry && (
        <PantrySheet
          pantry={pantry}
          learned={learned}
          index={index}
          onList={onListKeys}
          skipped={pantrySkipped}
          onPutAway={(rows) => {
            log('pantry', { put: rows.map((r) => r.name) })
            addToPantry(list.id, uid, rows)
          }}
          onSkip={(names) => {
            const next = { ...pantrySkipped }
            for (const n of names) next[itemKey(n)] = Date.now()
            setPantrySkipped(next)
            write(`pantrySkip:${list.id}`, JSON.stringify(next))
          }}
          onChange={(p, changes) => updatePantryItem(list.id, p.id, changes)}
          onUsedUp={(p) => {
            log('pantry', { usedUp: p.name, expires: p.expires || undefined })
            removeFromPantry(list.id, [p.id])
          }}
          onAddToList={(name, category) => {
            const known = index.find((s) => itemKey(s.name) === itemKey(name))
            onAdd({
              name,
              category: known?.category ?? category,
              aisle: known?.aisle ?? '',
              store: known?.store ?? '',
              price: known?.price ?? null,
              quantity: '',
            }, 'pantry')
          }}
          onClose={() => setShowPantry(false)}
        />
      )}

      {showUsuals && (
        <UsualsSheet
          rows={allUsuals}
          store={current}
          onAdd={(r) => addLearned(r.item)}
          onClose={() => setShowUsuals(false)}
        />
      )}

      {showRecipes && (
        <RecipesSheet
          recipes={recipes}
          onPick={(r: Recipe) => {
            setShowRecipes(false)
            setBulkRecipe({ id: r.id, name: r.name, url: r.url })
            setBulkText(r.ingredients.join('\n'))
          }}
          onNew={() => {
            setShowRecipes(false)
            setBulkRecipe({ name: '' })
            setBulkText('')
          }}
          onDelete={(r) => void deleteRecipe(list.id, r.id)}
          onClose={() => setShowRecipes(false)}
        />
      )}

      {bulkText !== null && (
        <BulkAddSheet
          key={bulkRecipe?.id ?? 'new'}
          initialText={bulkText}
          recipe={bulkRecipe}
          index={index}
          onList={onListKeys}
          onAdd={(rows) => {
            log('add', { how: bulkRecipe ? 'recipe' : 'bulk', count: rows.length, recipe: bulkRecipe?.name || undefined })
            addMany(rows)
          }}
          onSaveRecipe={(r, id) => {
            void saveRecipe(list.id, uid, r, id).then(
              () => !id && flash(`Saved "${r.name}" to Recipes`),
              () => flash("Couldn't save the recipe. Try again."),
            )
          }}
          fetchRecipe={serverAvailable ? readRecipe : undefined}
          onClose={() => {
            setBulkText(null)
            setBulkRecipe(undefined)
          }}
        />
      )}

      {askItem && current && (
        <AislePrompt
          key={askItem.id}
          itemName={askItem.name}
          store={current}
          recent={recentAisles}
          onSave={(aisle) => {
            updateItem(list, current, askItem, { aisle })
            log('aisle', { name: askItem.name, aisle, via: 'asked' })
            setAskAisle(null)
            flash(`Saved: ${askItem.name} is in ${/^[A-Z]?\d/i.test(aisle) ? `aisle ${aisle}` : aisle} at ${current}`)
          }}
          onSkip={() => setAskAisle(null)}
        />
      )}

      {toast && (
        <div className={`toast ${askItem && current ? "lifted" : ""}`} role="status">
          <span>{toast.text}</span>
          {toast.action && (
            <button className="link" onClick={toast.action.run}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}

      {editingItem && (
        <EditItemSheet
          item={withAisle(editingItem)}
          stores={list.stores}
          currentStore={current}
          priceHistory={
            current ? learned.find((l) => l.key === itemKey(editingItem.name))?.priceLog?.[storeKey(current)] : undefined
          }
          onScan={
            canPhoto && online
              ? async (photo) => {
                  const started = Date.now()
                  const { data, mediaType } = await shrinkPhoto(photo)
                  const r = await readTag(data, mediaType, list.id)
                  log('photo', { found: Boolean(r), ms: Date.now() - started, tag: r, chose: editingItem.name, matched: 'item' })
                  if (r) count('addPhoto')
                  return r
                }
              : undefined
          }
          onSave={(changes) => {
            log('edit', { name: editingItem.name, was: { category: editingItem.category, aisle: editingItem.aisle }, changes })
            updateItem(list, current, editingItem, changes)
          }}
          onGot={() => {
            toggle(editingItem)
            flash(`${editingItem.name} is in the cart`)
          }}
          onDelete={() => remove(editingItem)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
