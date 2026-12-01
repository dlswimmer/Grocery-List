import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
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
  it('anyone signed in can create a list that only includes themselves', async () => {
    const db = as(STRANGER)
    await assertSucceeds(setDoc(doc(db, 'lists/new'), {
      name: 'Mine', stores: [], ownerId: STRANGER.uid, memberEmails: [STRANGER.email],
    }))
    await assertFails(setDoc(doc(db, 'lists/sneaky'), {
      name: 'Mine', stores: [], ownerId: STRANGER.uid, memberEmails: [STRANGER.email, WIFE.email],
    }))
    await assertFails(setDoc(doc(db, 'lists/fake-owner'), {
      name: 'Mine', stores: [], ownerId: OWNER.uid, memberEmails: [STRANGER.email],
    }))
  })
  it('members can rename and share', async () => {
    const db = as(WIFE)
    await assertSucceeds(updateDoc(doc(db, 'lists/home'), { name: 'House', stores: ['Costco', 'Walmart', 'King Soopers'] }))
    await assertSucceeds(updateDoc(doc(db, 'lists/home'), { memberEmails: arrayUnion('kid@example.com') }))
  })
  it('members can save a walking order', async () => {
    await assertSucceeds(updateDoc(doc(as(WIFE), 'lists/home'), { 'walkOrder.costco': ['Produce', 'Frozen'] }))
    await assertFails(updateDoc(doc(as(WIFE), 'lists/home'), { walkOrder: 'nope' }))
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
    await assertFails(setDoc(doc(as(STRANGER), 'pushTokens/t2'), { ...mine(STRANGER), email: WIFE.email }))
    await assertFails(setDoc(doc(as(STRANGER), 'pushTokens/t2'), { ...mine(STRANGER), uid: WIFE.uid }))
    await assertSucceeds(setDoc(doc(as(WIFE), 'pushTokens/t3'), mine(WIFE)))
    await assertFails(setDoc(doc(as(STRANGER), 'pushTokens/t3'), mine(STRANGER)))
    await assertFails(deleteDoc(doc(as(STRANGER), 'pushTokens/t3')))
  })
})
