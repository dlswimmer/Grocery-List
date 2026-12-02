/** Installing the app to the home screen. */

export function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

/** Opened from the home screen rather than in a browser tab. */
export function isInstalled() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  )
}

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// Chrome and Edge (Android, desktop) offer an install prompt the app can show
// from its own button. Catch it early, before React mounts.
let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    listeners.forEach((l) => l())
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    listeners.forEach((l) => l())
  })
}

export function canPromptInstall() {
  return deferred !== null
}

export function onInstallChange(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Show the browser's install dialog. True if they installed it. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false
  const e = deferred
  deferred = null
  await e.prompt()
  const { outcome } = await e.userChoice
  listeners.forEach((l) => l())
  return outcome === 'accepted'
}

/** The message sent to someone a list was shared with. */
export function inviteText(listName: string, email: string, url: string) {
  return (
    `I shared our "${listName}" grocery list with you!\n\n` +
    `1. Open ${url}\n` +
    `2. Sign in with ${email} (tap "Sign in with Google", or "Sign in with email" and open the link it emails you).\n` +
    `3. Put it on your home screen: on iPhone tap the Share button, then "Add to Home Screen". On Android tap ⋮, then "Install app".`
  )
}

/** The message sent to someone invited to the app (no list shared yet). */
export function appInviteText(email: string, url: string) {
  return (
    `I invited you to our grocery list app!\n\n` +
    `1. Open ${url}\n` +
    `2. Sign in with ${email} (tap "Sign in with Google", or "Sign in with email" and open the link it emails you).\n` +
    `3. Put it on your home screen: on iPhone tap the Share button, then "Add to Home Screen". On Android tap ⋮, then "Install app".`
  )
}

/** Open the share sheet with `text`; else copy it. Returns what happened. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Grocery list', text })
      return 'shared'
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'cancelled'
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}
