import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'

/** Words for the "heading out" notification. */
export function headingOutMessage(who: string, store: string, listName: string) {
  const where = store ? ` to ${store}` : ' to the store'
  return {
    title: `${who} is heading${where}`,
    body: `Add anything you need to ${listName} now.`,
  }
}

/** First name from a Google display name or email. */
export function firstName(displayName: string | undefined, email: string): string {
  return (displayName || email).split(/[\s@]/)[0] || 'Someone'
}

/**
 * Send a notification to every device registered by the other members of a
 * list. Tokens that are no longer valid are deleted.
 */
export async function notifyMembers(emails: string[], message: { title: string; body: string }, tag = 'heading-out') {
  if (!emails.length) return { sent: 0 }
  const db = getFirestore()
  const snaps = await Promise.all(
    // Firestore "in" takes up to 30 values; lists have far fewer members.
    [db.collection('pushTokens').where('email', 'in', emails.slice(0, 30)).get()],
  )
  const tokens = snaps.flatMap((s) => s.docs.map((d) => d.id))
  if (!tokens.length) return { sent: 0 }
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    webpush: {
      notification: { ...message, icon: '/pwa-192.png', badge: '/pwa-192.png', tag },
      fcmOptions: { link: '/' },
    },
  })
  const stale = res.responses
    .map((r, i) => (!r.success && /not-registered|invalid-registration/.test(r.error?.code ?? '') ? tokens[i] : null))
    .filter((t): t is string => t !== null)
  await Promise.all(stale.map((t) => db.collection('pushTokens').doc(t).delete()))
  return { sent: res.successCount }
}
