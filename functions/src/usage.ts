import { FieldValue, getFirestore } from 'firebase-admin/firestore'

/** Photos a saved Claude key can read per day, in case something loops. */
export const DAILY_PHOTO_CAP = 40

/** "2026-12-01" in Colorado time, so a "day" matches the household's day. */
export function localDay(at = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(at)
}

/** The last `n` days, oldest first. */
export function lastDays(n: number, at = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => localDay(new Date(at.getTime() - (n - 1 - i) * 86_400_000)))
}

/**
 * Count one photo against the key owner's daily cap and the app-wide daily
 * stats. Returns false (and counts nothing) when the cap is reached.
 */
export async function countPhoto(payerUid: string): Promise<boolean> {
  const db = getFirestore()
  const day = localDay()
  const ref = db.collection('usage').doc(`${payerUid}_${day}`)
  const ok = await db.runTransaction(async (tx) => {
    const n = ((await tx.get(ref)).data()?.photos as number | undefined) ?? 0
    if (n >= DAILY_PHOTO_CAP) return false
    tx.set(ref, { uid: payerUid, day, photos: n + 1 }, { merge: true })
    return true
  })
  if (ok) await db.collection('stats').doc(day).set({ day, photos: FieldValue.increment(1) }, { merge: true })
  return ok
}
