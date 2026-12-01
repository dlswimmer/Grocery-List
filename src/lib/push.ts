/** Phone notifications through Firebase Cloud Messaging. */
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { httpsCallable, getFunctions } from 'firebase/functions'
import { app, auth, db } from '../firebase'

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY

export type PushState = 'unsupported' | 'needs-install' | 'off' | 'on' | 'blocked'

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}
function isInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

export async function pushState(): Promise<PushState> {
  if (!VAPID_KEY || !(await isSupported().catch(() => false))) {
    // iPhones only allow web notifications for apps added to the Home Screen.
    return isIos() && !isInstalled() ? 'needs-install' : 'unsupported'
  }
  if (Notification.permission === 'denied') return 'blocked'
  if (Notification.permission !== 'granted') return 'off'
  try {
    return localStorage.getItem('pushToken') ? 'on' : 'off'
  } catch {
    return 'off'
  }
}

async function registration() {
  return navigator.serviceWorker.register('/push-sw.js', { scope: '/firebase-cloud-messaging-push-scope' })
}

/** Ask permission, get this device's token, and save it so others can notify you. */
export async function enablePush(): Promise<PushState> {
  const user = auth.currentUser
  if (!user?.email) return 'off'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const token = await getToken(getMessaging(app), {
    vapidKey: VAPID_KEY,
    serviceWorkerRegistration: await registration(),
  })
  await setDoc(doc(db, 'pushTokens', token), {
    uid: user.uid,
    email: user.email.toLowerCase(),
    updatedAt: serverTimestamp(),
  })
  try {
    localStorage.setItem('pushToken', token)
  } catch {
    /* fine */
  }
  return 'on'
}

export async function disablePush(): Promise<PushState> {
  try {
    await deleteToken(getMessaging(app))
    localStorage.removeItem('pushToken')
  } catch {
    /* already gone */
  }
  return 'off'
}

/** Tell the list's other members you're heading to a store. Returns how many devices were notified. */
export async function sendHeadingOut(listId: string, store: string): Promise<number> {
  const call = httpsCallable<{ listId: string; store: string }, { sent: number }>(
    getFunctions(app, 'us-central1'),
    'headingOut',
  )
  return (await call({ listId, store })).data.sent
}
