import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'

let env
const OWNER = { uid: 'david', email: 'david@example.com' }
const WIFE = { uid: 'wife', email: 'wife@example.com' }
const STRANGER = { uid: 'x', email: 'stranger@example.com' }
const FRIEND = { uid: 'friend', email: 'friend@example.com' } // invited, but not on the list

const as = (u, verified = true) =>
  env.authenticatedContext(u.uid, { email: u.email, email_verified: verified }).firestore()

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-grocery',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  })
})
afterAll(() => env.cleanup())

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'lists/home'), {
      name: 'Home', stores: ['Costco'], ownerId: OWNER.uid,
      memberEmails: [OWNER.email, WIFE.email],
    })
    await setDoc(doc(db, 'lists/home/items/milk'), { name: 'Milk', checked: false })
    await setDoc(doc(db, 'lists/home/catalog/milk'), { name: 'Milk', category: 'Dairy & Eggs' })
    for (const u of [WIFE, FRIEND]) await setDoc(doc(db, `allowedUsers/${u.email}`), { invitedBy: OWNER.email })
    await setDoc(doc(db, `allowedUsers/${OWNER.email}`), { invitedBy: 'admin' })
  })
})

describe('lists', () => {
  it('members can query their lists by email', async () => {
    await assertSucceeds(
      getDocs(query(collection(as(WIFE), 'lists'), where('memberEmails', 'array-contains', WIFE.email))),
    )
  })
  it('non-members cannot read or query', async () => {
    await assertFails(getDoc(doc(as(STRANGER), 'lists/home')))
    await assertFails(getDocs(collection(as(STRANGER), 'lists')))
  })
  it('unverified emails are rejected', async () => {
    await assertFails(getDoc(doc(as(WIFE, false), 'lists/home')))
  })
  it('invited people can create a list that only includes themselves', async () => {
    const db = as(FRIEND)
    await assertSucceeds(setDoc(doc(db, 'lists/new'), {
      name: 'Mine', stores: [], ownerId: FRIEND.uid, memberEmails: [FRIEND.email],
    }))
    await assertFails(setDoc(doc(db, 'lists/sneaky'), {
      name: 'Mine', stores: [], ownerId: FRIEND.uid, memberEmails: [FRIEND.email, WIFE.email],
    }))
    await assertFails(setDoc(doc(db, 'lists/fake-owner'), {
      name: 'Mine', stores: [], ownerId: OWNER.uid, memberEmails: [FRIEND.email],
    }))
  })
  it("people who weren't invited can't create lists", async () => {
    await assertFails(setDoc(doc(as(STRANGER), 'lists/new'), {
      name: 'Mine', stores: [], ownerId: STRANGER.uid, memberEmails: [STRANGER.email],
    }))
  })
  it('members can rename and share', async () => {
    const db = as(WIFE)
    await assertSucceeds(updateDoc(doc(db, 'lists/home'), { name: 'House', stores: ['Costco', 'Walmart', 'King Soopers'] }))
    await assertSucceeds(updateDoc(doc(db, 'lists/home'), { memberEmails: arrayUnion(FRIEND.email) }))
  })
  it("lists can only be shared with people already in the app", async () => {
    await assertFails(updateDoc(doc(as(WIFE), 'lists/home'), { memberEmails: arrayUnion('kid@example.com') }))
    await assertFails(updateDoc(doc(as(OWNER), 'lists/home'), { memberEmails: arrayUnion('kid@example.com') }))
    await assertFails(updateDoc(doc(as(OWNER), 'lists/home'), { memberEmails: arrayUnion(FRIEND.email, 'kid@example.com') }))
  })
  it('members can save a walking order', async () => {
    await assertSucceeds(updateDoc(doc(as(WIFE), 'lists/home'), { 'walkOrder.costco': ['Produce', 'Frozen'] }))
    await assertFails(updateDoc(doc(as(WIFE), 'lists/home'), { walkOrder: 'nope' }))
  })
  it("members can say they're shopping", async () => {
    await assertSucceeds(updateDoc(doc(as(WIFE), 'lists/home'), { 'shopping.wife': { name: 'Sam', store: 'Costco', at: 1 } }))
    await assertFails(updateDoc(doc(as(WIFE), 'lists/home'), { shopping: 'nope' }))
  })
  it('only the owner can remove other members; anyone can leave', async () => {
    await assertFails(updateDoc(doc(as(WIFE), 'lists/home'), { memberEmails: arrayRemove(OWNER.email) }))
    await assertSucceeds(updateDoc(doc(as(WIFE), 'lists/home'), { memberEmails: arrayRemove(WIFE.email) }))
  })
  it('owner can remove a member', async () => {
    await assertSucceeds(updateDoc(doc(as(OWNER), 'lists/home'), { memberEmails: arrayRemove(WIFE.email) }))
  })
  it('nobody can change the owner', async () => {
    await assertFails(updateDoc(doc(as(WIFE), 'lists/home'), { ownerId: WIFE.uid }))
  })
  it('strangers cannot add themselves', async () => {
    await assertFails(updateDoc(doc(as(STRANGER), 'lists/home'), { memberEmails: arrayUnion(STRANGER.email) }))
  })
  it('only the owner can delete', async () => {
    await assertFails(deleteDoc(doc(as(WIFE), 'lists/home')))
    await assertSucceeds(deleteDoc(doc(as(OWNER), 'lists/home')))
  })
})

describe('items and catalog', () => {
  it('members can read and write items and the learned catalog', async () => {
    const db = as(WIFE)
    await assertSucceeds(getDocs(collection(db, 'lists/home/items')))
    await assertSucceeds(setDoc(doc(db, 'lists/home/items/eggs'), { name: 'Eggs', checked: false }))
    await assertSucceeds(updateDoc(doc(db, 'lists/home/items/milk'), { checked: true }))
    await assertSucceeds(deleteDoc(doc(db, 'lists/home/items/milk')))
    await assertSucceeds(setDoc(doc(db, 'lists/home/catalog/eggs'), { name: 'Eggs' }))
  })
  it('non-members cannot touch items or catalog', async () => {
    const db = as(STRANGER)
    await assertFails(getDocs(collection(db, 'lists/home/items')))
    await assertFails(setDoc(doc(db, 'lists/home/items/eggs'), { name: 'Eggs' }))
    await assertFails(getDoc(doc(db, 'lists/home/catalog/milk')))
  })
  it('prices must be numbers', async () => {
    const db = as(WIFE)
    await assertSucceeds(setDoc(doc(db, 'lists/home/items/a'), { name: 'A', price: 3.49 }))
    await assertSucceeds(setDoc(doc(db, 'lists/home/items/b'), { name: 'B', price: null }))
    await assertFails(setDoc(doc(db, 'lists/home/items/c'), { name: 'C', price: 'cheap' }))
  })
  it('items need a name', async () => {
    await assertFails(setDoc(doc(as(WIFE), 'lists/home/items/blank'), { name: '' }))
  })
  it('members can save and remove receipts; others cannot see them', async () => {
    const r = { store: 'Costco', date: 1764600000000, total: 123.45, items: [{ name: 'Milk', price: 3.29 }], scannedBy: 'x' }
    await assertSucceeds(setDoc(doc(as(WIFE), 'lists/home/receipts/r1'), r))
    await assertFails(setDoc(doc(as(WIFE), 'lists/home/receipts/r2'), { ...r, total: 'lots' }))
    await assertFails(getDoc(doc(as(STRANGER), 'lists/home/receipts/r1')))
    await assertFails(setDoc(doc(as(STRANGER), 'lists/home/receipts/r3'), r))
    await assertSucceeds(deleteDoc(doc(as(WIFE), 'lists/home/receipts/r1')))
  })

  it('members can save and remove recipes; others cannot see them', async () => {
    const r = { name: 'Tacos', url: '', ingredients: ['1 lb chicken'], addedBy: WIFE.uid, usedAt: 1 }
    await assertSucceeds(setDoc(doc(as(WIFE), 'lists/home/recipes/t'), r))
    await assertFails(setDoc(doc(as(WIFE), 'lists/home/recipes/u'), { ...r, ingredients: 'chicken' }))
    await assertFails(getDoc(doc(as(STRANGER), 'lists/home/recipes/t')))
    await assertFails(setDoc(doc(as(STRANGER), 'lists/home/recipes/v'), r))
    await assertSucceeds(deleteDoc(doc(as(WIFE), 'lists/home/recipes/t')))
  })

  it('members can keep a pantry with use-by dates; others cannot see it', async () => {
    const p = { name: 'Milk', category: 'Dairy & Eggs', quantity: '', expires: '2026-12-20', addedBy: WIFE.uid, addedAt: 1 }
    await assertSucceeds(setDoc(doc(as(WIFE), 'lists/home/pantry/m'), p))
    await assertSucceeds(setDoc(doc(as(WIFE), 'lists/home/pantry/r'), { ...p, name: 'Rice', expires: '' }))
    await assertSucceeds(updateDoc(doc(as(WIFE), 'lists/home/pantry/m'), { expires: '2026-12-22' }))
    await assertFails(setDoc(doc(as(WIFE), 'lists/home/pantry/x'), { ...p, expires: 'soon' }))
    await assertFails(setDoc(doc(as(WIFE), 'lists/home/pantry/y'), { ...p, extra: true }))
    await assertFails(getDoc(doc(as(STRANGER), 'lists/home/pantry/m')))
    await assertFails(setDoc(doc(as(STRANGER), 'lists/home/pantry/z'), p))
    await assertSucceeds(deleteDoc(doc(as(WIFE), 'lists/home/pantry/m')))
  })
})

describe('trip log', () => {
  it('members can add entries as themselves and read them', async () => {
    const db = as(WIFE)
    await assertSucceeds(addDoc(collection(db, 'lists/home/log'), { ev: 'check', by: WIFE.uid, t: 1 }))
    await assertSucceeds(getDocs(collection(db, 'lists/home/log')))
  })
  it("entries can't be signed as someone else, changed, or seen by non-members", async () => {
    await assertFails(addDoc(collection(as(WIFE), 'lists/home/log'), { ev: 'check', by: OWNER.uid, t: 1 }))
    const ref = await addDoc(collection(as(WIFE), 'lists/home/log'), { ev: 'check', by: WIFE.uid, t: 1 })
    await assertFails(updateDoc(doc(as(WIFE), ref.path), { ev: 'edited' }))
    await assertFails(addDoc(collection(as(STRANGER), 'lists/home/log'), { ev: 'check', by: STRANGER.uid, t: 1 }))
    await assertFails(getDocs(collection(as(STRANGER), 'lists/home/log')))
  })
})

describe('push tokens', () => {
  const mine = (u) => ({ uid: u.uid, email: u.email, updatedAt: 1 })
  it('you can save and remove your own device token, but nobody can read tokens', async () => {
    await assertSucceeds(setDoc(doc(as(WIFE), 'pushTokens/t1'), mine(WIFE)))
    await assertSucceeds(setDoc(doc(as(WIFE), 'pushTokens/t1'), mine(WIFE)))
    await assertFails(getDoc(doc(as(WIFE), 'pushTokens/t1')))
    await assertFails(getDocs(collection(as(WIFE), 'pushTokens')))
    await assertSucceeds(deleteDoc(doc(as(WIFE), 'pushTokens/t1')))
  })
  it("you can't save a token as someone else or take over theirs", async () => {
    await assertSucceeds(setDoc(doc(as(FRIEND), 'pushTokens/t2'), mine(FRIEND)))
    await assertFails(setDoc(doc(as(FRIEND), 'pushTokens/t2'), { ...mine(FRIEND), email: WIFE.email }))
    await assertFails(setDoc(doc(as(FRIEND), 'pushTokens/t4'), { ...mine(FRIEND), uid: WIFE.uid }))
    await assertSucceeds(setDoc(doc(as(WIFE), 'pushTokens/t3'), mine(WIFE)))
    await assertFails(setDoc(doc(as(FRIEND), 'pushTokens/t3'), mine(FRIEND)))
    await assertFails(deleteDoc(doc(as(FRIEND), 'pushTokens/t3')))
    await assertFails(setDoc(doc(as(STRANGER), 'pushTokens/t5'), mine(STRANGER)))
  })
})

describe('invites', () => {
  const invite = (by) => ({ invitedBy: by.email, invitedAt: 1 })
  it('you can check your own invite, not anyone else\'s or the list of them', async () => {
    await assertSucceeds(getDoc(doc(as(WIFE), `allowedUsers/${WIFE.email}`)))
    await assertSucceeds(getDoc(doc(as(STRANGER), `allowedUsers/${STRANGER.email}`)))
    await assertFails(getDoc(doc(as(WIFE), `allowedUsers/${OWNER.email}`)))
    await assertFails(getDocs(collection(as(OWNER), 'allowedUsers')))
  })
  it('only admins can invite, signed as themselves', async () => {
    await assertSucceeds(setDoc(doc(as(OWNER), 'allowedUsers/kid@example.com'), invite(OWNER)))
    await assertFails(setDoc(doc(as(WIFE), 'allowedUsers/pal@example.com'), invite(WIFE)))
    await assertFails(setDoc(doc(as(OWNER), 'allowedUsers/other@example.com'), invite(WIFE)))
    await assertFails(setDoc(doc(as(OWNER), 'allowedUsers/Caps@example.com'), invite(OWNER)))
  })
  it('nobody can make an admin from the app', async () => {
    await assertFails(setDoc(doc(as(OWNER), 'allowedUsers/kid@example.com'), { invitedBy: 'admin', invitedAt: 1 }))
    await assertFails(setDoc(doc(as(OWNER), 'allowedUsers/kid@example.com'), { ...invite(OWNER), admin: true }))
  })
  it("people who weren't invited can't invite themselves or anyone", async () => {
    await assertFails(setDoc(doc(as(STRANGER), `allowedUsers/${STRANGER.email}`), invite(STRANGER)))
    await assertFails(setDoc(doc(as(STRANGER), 'allowedUsers/pal@example.com'), invite(STRANGER)))
  })
  it('invites cannot be changed or removed from the app', async () => {
    await assertFails(setDoc(doc(as(OWNER), `allowedUsers/${FRIEND.email}`), invite(OWNER)))
    await assertFails(deleteDoc(doc(as(OWNER), `allowedUsers/${FRIEND.email}`)))
  })
})

describe('your own Claude key', () => {
  const key = { key: 'sk-ant-test-1234567890', updatedAt: 1 }
  it('invited people can save, replace and remove their own key', async () => {
    await assertSucceeds(setDoc(doc(as(WIFE), `userKeys/${WIFE.uid}`), key))
    await assertSucceeds(setDoc(doc(as(WIFE), `userKeys/${WIFE.uid}`), { ...key, key: 'sk-ant-other-12345678' }))
    await assertSucceeds(deleteDoc(doc(as(WIFE), `userKeys/${WIFE.uid}`)))
  })
  it('nobody can read a saved key, not even its owner', async () => {
    await assertSucceeds(setDoc(doc(as(WIFE), `userKeys/${WIFE.uid}`), key))
    await assertFails(getDoc(doc(as(WIFE), `userKeys/${WIFE.uid}`)))
    await assertFails(getDoc(doc(as(OWNER), `userKeys/${WIFE.uid}`)))
  })
  it("you can't set someone else's key, extra fields, or a key without an invite", async () => {
    await assertFails(setDoc(doc(as(WIFE), `userKeys/${OWNER.uid}`), key))
    await assertFails(setDoc(doc(as(WIFE), `userKeys/${WIFE.uid}`), { ...key, photos: true }))
    await assertFails(setDoc(doc(as(STRANGER), `userKeys/${STRANGER.uid}`), key))
  })
})
