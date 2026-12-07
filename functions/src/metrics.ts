/**
 * General usage counts for the admin screen: how often things happen, never
 * what's on anyone's list. Counts go into stats/{day}.ev; "active" marks one
 * doc per person per day; app errors keep only the message and app version.
 */
import { HttpsError, onCall } from 'firebase-functions/https'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { localDay } from './usage.js'
import { firstName, notifyMembers } from './push.js'

/** Things the app counts. Anything else sent is ignored. */
export const EVENTS = [
  'addSuggested', // tapped an autocomplete suggestion
  'addTyped', // typed a name and pressed Add
  'addPhoto', // added from a shelf-tag photo
  'addVoice', // added by saying it
  'checked', // ticked off into the cart
  'cleared', // Clear cart
  'editCategory', // changed an item's category afterwards
  'editAisle', // changed an item's aisle afterwards
  'inviteSent', // used Send invite
  'photoNone', // photo read, but no product found (server)
  'photoFailed', // photo couldn't be read (server)
] as const
export type EventName = (typeof EVENTS)[number]

/** Keep only known events with sane counts. */
export function cleanCounts(raw: unknown): Partial<Record<EventName, number>> {
  const out: Partial<Record<EventName, number>> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const name of EVENTS) {
    const n = Math.floor(Number((raw as Record<string, unknown>)[name]))
    if (Number.isFinite(n) && n > 0) out[name] = Math.min(n, 500)
  }
  return out
}

export async function bump(counts: Partial<Record<EventName, number>>, day = localDay()) {
  const ev: Record<string, FieldValue> = {}
  for (const [k, n] of Object.entries(counts)) ev[k] = FieldValue.increment(n)
  if (!Object.keys(ev).length) return
  await getFirestore().collection('stats').doc(day).set({ day, ev }, { merge: true })
}

function signedInEmail(auth: { token: { email?: string; email_verified?: boolean } } | undefined) {
  const email = auth?.token.email?.toLowerCase()
  if (!email || auth?.token.email_verified !== true) throw new HttpsError('unauthenticated', 'Sign in first.')
  return email
}

const clip = (v: unknown, n: number) =>
  String(v ?? '')
    .trim()
    .slice(0, n)

/** The app reports in every minute or so while open, and when it's put away. */
export const track = onCall(async (req) => {
  const email = signedInEmail(req.auth)
  const db = getFirestore()
  if (!(await db.collection('allowedUsers').doc(email).get()).exists) return { ok: false }
  const day = localDay()
  const version = clip(req.data?.version, 20) || 'unknown'
  await Promise.all([
    db
      .collection('active')
      .doc(`${req.auth!.uid}_${day}`)
      .set(
        { uid: req.auth!.uid, day, installed: req.data?.installed === true, version, at: FieldValue.serverTimestamp() },
        { merge: true },
      ),
    bump(cleanCounts(req.data?.counts), day),
    ...(Array.isArray(req.data?.errors) ? req.data.errors.slice(0, 3) : []).map((m: unknown) =>
      db.collection('errors').add({ day, message: clip(m, 200), version, at: FieldValue.serverTimestamp() }),
    ),
  ])
  return { ok: true }
})

/** A suggestion or comment for the admin. Notifies them. */
export const sendFeedback = onCall(async (req) => {
  const email = signedInEmail(req.auth)
  const db = getFirestore()
  if (!(await db.collection('allowedUsers').doc(email).get()).exists) {
    throw new HttpsError('permission-denied', 'This app is invite only.')
  }
  const text = clip(req.data?.text, 2000)
  if (!text) throw new HttpsError('invalid-argument', 'Write something first.')
  await db.collection('feedback').add({
    email,
    text,
    version: clip(req.data?.version, 20),
    installed: req.data?.installed === true,
    at: FieldValue.serverTimestamp(),
  })
  const admins = await db.collection('allowedUsers').where('invitedBy', '==', 'admin').get()
  const who = firstName(req.auth?.token.name as string | undefined, email)
  await notifyMembers(
    admins.docs.map((d) => d.id).filter((e) => e !== email),
    { title: `Suggestion from ${who}`, body: text.slice(0, 120) },
    'feedback',
  ).catch(() => undefined)
  return { ok: true }
})
