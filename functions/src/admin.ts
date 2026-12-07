/**
 * Admin tools for whoever was added by hand in the console (invitedBy "admin"):
 * general usage numbers, inviting people, and removing someone from the app.
 * Never returns list names or what's on anyone's list.
 */
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/https'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { getAuth, type UserRecord } from 'firebase-admin/auth'
import { DAILY_PHOTO_CAP, lastDays } from './usage.js'
import { firstName, notifyMembers } from './push.js'

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

async function isAdminEmail(email: string) {
  const doc = await getFirestore().collection('allowedUsers').doc(email).get()
  return doc.data()?.invitedBy === 'admin'
}

async function requireAdmin(req: CallableRequest): Promise<string> {
  const email = req.auth?.token.email?.toLowerCase()
  if (!email || req.auth?.token.email_verified !== true) throw new HttpsError('unauthenticated', 'Sign in first.')
  if (!(await isAdminEmail(email))) throw new HttpsError('permission-denied', 'Only the app admin can do that.')
  return email
}

async function allAuthUsers(): Promise<UserRecord[]> {
  const out: UserRecord[] = []
  let page: string | undefined
  do {
    const r = await getAuth().listUsers(1000, page)
    out.push(...r.users)
    page = r.pageToken
  } while (page)
  return out
}

const ms = (t: unknown) => (t && typeof (t as { toMillis?: () => number }).toMillis === 'function' ? (t as { toMillis: () => number }).toMillis() : null)

export interface AdminUser {
  email: string
  admin: boolean
  invitedBy: string
  invitedAt: number | null
  lastActive: number | null
  disabled: boolean
  listsOwned: number
  listsJoined: number
  hasKey: boolean
  photos30: number
}

export const adminStats = onCall(async (req) => {
  await requireAdmin(req)
  const db = getFirestore()
  const days14 = lastDays(14)
  const days30 = lastDays(30)
  const [invites, lists, items, keys, usage, stats, authUsers, requests, active, errors, feedback] = await Promise.all([
    db.collection('allowedUsers').get(),
    db.collection('lists').select('ownerId', 'memberEmails').get(),
    db.collectionGroup('items').count().get(),
    db.collection('userKeys').select().get(),
    db.collection('usage').where('day', '>=', days30[0]).get(),
    db.getAll(...days14.map((d) => db.collection('stats').doc(d))),
    allAuthUsers(),
    db.collection('inviteRequests').orderBy('requestedAt', 'desc').limit(50).get(),
    db.collection('active').where('day', '>=', days14[0]).get(),
    db.collection('errors').where('day', '>=', days14[0]).get(),
    db.collection('feedback').orderBy('at', 'desc').limit(30).get(),
  ])

  const byEmail = new Map(authUsers.filter((u) => u.email).map((u) => [u.email!.toLowerCase(), u]))
  const keyUids = new Set(keys.docs.map((d) => d.id))
  const photosByUid = new Map<string, number>()
  for (const d of usage.docs) photosByUid.set(d.data().uid, (photosByUid.get(d.data().uid) ?? 0) + (d.data().photos ?? 0))

  const users: AdminUser[] = invites.docs.map((d) => {
    const data = d.data()
    const u = byEmail.get(d.id)
    const uid = u?.uid ?? ''
    const memberOf = lists.docs.filter((l) => (l.data().memberEmails as string[] | undefined)?.includes(d.id))
    const owned = memberOf.filter((l) => l.data().ownerId === uid).length
    return {
      email: d.id,
      admin: data.invitedBy === 'admin',
      invitedBy: String(data.invitedBy ?? ''),
      invitedAt: ms(data.invitedAt),
      lastActive: u?.metadata.lastRefreshTime ? Date.parse(u.metadata.lastRefreshTime) : u?.metadata.lastSignInTime ? Date.parse(u.metadata.lastSignInTime) : null,
      disabled: u?.disabled ?? false,
      listsOwned: owned,
      listsJoined: memberOf.length - owned,
      hasKey: keyUids.has(uid),
      photos30: photosByUid.get(uid) ?? 0,
    }
  })
  users.sort((a, b) => (b.lastActive ?? 0) - (a.lastActive ?? 0))

  const usage14 = summarize(
    days14,
    stats.map((d) => (d.data()?.ev ?? {}) as Record<string, number>),
    active.docs.map((d) => d.data() as ActiveDoc),
    errors.docs.map((d) => ({ day: String(d.data().day), message: String(d.data().message ?? ''), version: String(d.data().version ?? ''), at: ms(d.data().at) ?? 0 })),
  )
  const invited = invites.docs.map((d) => byEmail.get(d.id))
  const signIn = { google: 0, email: 0, notYet: 0 }
  for (const u of invited) {
    if (!u) signIn.notYet++
    else if (u.providerData.some((p) => p.providerId === 'google.com')) signIn.google++
    else signIn.email++
  }

  return {
    ...usage14,
    signIn,
    feedback: feedback.docs.map((d) => ({
      id: d.id,
      email: String(d.data().email ?? ''),
      text: String(d.data().text ?? ''),
      at: ms(d.data().at),
    })),
    totals: { users: users.length, lists: lists.size, items: items.data().count },
    photosByDay: days14.map((day, i) => ({ day, photos: (stats[i].data()?.photos as number | undefined) ?? 0 })),
    photoCap: DAILY_PHOTO_CAP,
    users,
    requests: requests.docs.map((d) => ({
      email: d.id,
      requestedBy: String(d.data().requestedBy ?? ''),
      requestedAt: ms(d.data().requestedAt),
      note: String(d.data().note ?? ''),
    })),
  }
})

export interface ActiveDoc {
  uid: string
  day: string
  installed?: boolean
  version?: string
}

/** Roll the last 14 days of counts into what the admin screen shows. */
export function summarize(
  days: string[],
  events: Record<string, number>[],
  active: ActiveDoc[],
  errors: { day: string; message: string; version: string; at: number }[],
) {
  const sum = (name: string) => events.reduce((n, ev) => n + (Number(ev[name]) || 0), 0)
  const week = new Set(days.slice(-7))
  const lastSeen = new Map<string, ActiveDoc>()
  for (const a of [...active].sort((x, y) => x.day.localeCompare(y.day))) if (week.has(a.day)) lastSeen.set(a.uid, a)
  const versions = new Map<string, number>()
  for (const a of lastSeen.values()) versions.set(a.version || 'unknown', (versions.get(a.version || 'unknown') ?? 0) + 1)
  const messages = new Map<string, { message: string; count: number; last: number; version: string }>()
  for (const e of errors) {
    const m = messages.get(e.message) ?? { message: e.message, count: 0, last: 0, version: e.version }
    m.count++
    if (e.at >= m.last) Object.assign(m, { last: e.at, version: e.version })
    messages.set(e.message, m)
  }
  return {
    byDay: days.map((day, i) => ({
      day,
      active: active.filter((a) => a.day === day).length,
      added: (Number(events[i].addSuggested) || 0) + (Number(events[i].addTyped) || 0) + (Number(events[i].addPhoto) || 0) + (Number(events[i].addVoice) || 0),
      checked: Number(events[i].checked) || 0,
      errors: errors.filter((e) => e.day === day).length,
    })),
    weekActive: lastSeen.size,
    weekInstalled: [...lastSeen.values()].filter((a) => a.installed).length,
    versions: [...versions].map(([version, people]) => ({ version, people })).sort((a, b) => b.people - a.people),
    events: {
      addSuggested: sum('addSuggested'),
      addTyped: sum('addTyped'),
      addPhoto: sum('addPhoto'),
      addVoice: sum('addVoice'),
      checked: sum('checked'),
      cleared: sum('cleared'),
      editCategory: sum('editCategory'),
      editAisle: sum('editAisle'),
      inviteSent: sum('inviteSent'),
      photoNone: sum('photoNone'),
      photoFailed: sum('photoFailed'),
    },
    errors: [...messages.values()].sort((a, b) => b.last - a.last).slice(0, 8),
  }
}

/** A suggestion has been dealt with. */
export const adminFeedbackDone = onCall(async (req) => {
  await requireAdmin(req)
  const id = String(req.data?.id ?? '')
  if (!/^[\w-]{1,40}$/.test(id)) throw new HttpsError('invalid-argument', 'Missing id.')
  await getFirestore().collection('feedback').doc(id).delete()
  return { ok: true }
})

/** Let someone into the app (and back in, if they were removed). */
export const adminInvite = onCall(async (req) => {
  const me = await requireAdmin(req)
  const email = String(req.data?.email ?? '').trim().toLowerCase()
  if (!EMAIL.test(email)) throw new HttpsError('invalid-argument', 'Enter their Google email address.')
  const ref = getFirestore().collection('allowedUsers').doc(email)
  if (!(await ref.get()).exists) await ref.set({ invitedBy: me, invitedAt: FieldValue.serverTimestamp() })
  const u = await getAuth().getUserByEmail(email).catch(() => null)
  if (u?.disabled) await getAuth().updateUser(u.uid, { disabled: false })
  await getFirestore().collection('inviteRequests').doc(email).delete()
  return { ok: true }
})

export const adminDeclineRequest = onCall(async (req) => {
  await requireAdmin(req)
  const email = String(req.data?.email ?? '').trim().toLowerCase()
  if (!EMAIL.test(email)) throw new HttpsError('invalid-argument', 'Missing email.')
  await getFirestore().collection('inviteRequests').doc(email).delete()
  return { ok: true }
})

/**
 * Ask the admin to let someone in. People already in can ask for anyone;
 * someone signed in but not invited can ask for themselves. The admin gets a
 * notification and approves or declines it in the admin screen.
 */
export const requestInvite = onCall(async (req) => {
  const me = req.auth?.token.email?.toLowerCase()
  if (!me || req.auth?.token.email_verified !== true) throw new HttpsError('unauthenticated', 'Sign in with Google first.')
  const db = getFirestore()
  const invited = (await db.collection('allowedUsers').doc(me).get()).exists
  const email = invited ? String(req.data?.email ?? '').trim().toLowerCase() : me
  if (!EMAIL.test(email)) throw new HttpsError('invalid-argument', 'Enter their Google email address.')
  if ((await db.collection('allowedUsers').doc(email).get()).exists) return { status: 'already-in' }
  const ref = db.collection('inviteRequests').doc(email)
  if ((await ref.get()).exists) return { status: 'already-requested' }
  const note = String(req.data?.note ?? '').trim().slice(0, 200)
  await ref.set({ requestedBy: me, requestedAt: FieldValue.serverTimestamp(), ...(note ? { note } : {}) })
  const admins = await db.collection('allowedUsers').where('invitedBy', '==', 'admin').get()
  const who = firstName(req.auth?.token.name as string | undefined, me)
  await notifyMembers(
    admins.docs.map((d) => d.id),
    { title: 'Invite request', body: email === me ? `${email} is asking to use the app.` : `${who} asked you to invite ${email}.` },
    'invite-request',
  ).catch(() => undefined)
  return { status: 'requested' }
})

/**
 * Remove someone from the app: their invite, their place on every list, their
 * notifications and saved key; and turn off their sign-in. Lists they made are
 * kept (other members keep them). Admins can't be removed here.
 */
export const adminRemoveUser = onCall(async (req) => {
  const me = await requireAdmin(req)
  const email = String(req.data?.email ?? '').trim().toLowerCase()
  if (!EMAIL.test(email)) throw new HttpsError('invalid-argument', 'Missing email.')
  if (email === me || (await isAdminEmail(email))) throw new HttpsError('failed-precondition', "Admins can't be removed here.")
  const db = getFirestore()
  const [lists, tokens] = await Promise.all([
    db.collection('lists').where('memberEmails', 'array-contains', email).get(),
    db.collection('pushTokens').where('email', '==', email).get(),
  ])
  const batch = db.batch()
  batch.delete(db.collection('allowedUsers').doc(email))
  for (const l of lists.docs) batch.update(l.ref, { memberEmails: FieldValue.arrayRemove(email) })
  for (const t of tokens.docs) batch.delete(t.ref)
  const u = await getAuth().getUserByEmail(email).catch(() => null)
  if (u) batch.delete(db.collection('userKeys').doc(u.uid))
  await batch.commit()
  if (u) {
    await getAuth().updateUser(u.uid, { disabled: true })
    await getAuth().revokeRefreshTokens(u.uid)
  }
  return { removedFromLists: lists.size }
})
