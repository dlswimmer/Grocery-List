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
  const [invites, lists, items, keys, usage, stats, authUsers, requests] = await Promise.all([
    db.collection('allowedUsers').get(),
    db.collection('lists').select('ownerId', 'memberEmails').get(),
    db.collectionGroup('items').count().get(),
    db.collection('userKeys').select().get(),
    db.collection('usage').where('day', '>=', days30[0]).get(),
    db.getAll(...days14.map((d) => db.collection('stats').doc(d))),
    allAuthUsers(),
    db.collection('inviteRequests').orderBy('requestedAt', 'desc').limit(50).get(),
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

  return {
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
