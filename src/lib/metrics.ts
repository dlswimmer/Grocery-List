/**
 * General usage counts for the admin screen: how many times things happen,
 * never names or what's on a list. Counts are kept in memory and sent about
 * once a minute while the app is open, and when it's put away.
 */
import { isInstalled } from './install'
import { serverAvailable, track, type UsageEvents } from './server'
import { VERSION } from '../data/changelog'

declare const __APP_VERSION__: string | undefined
/** The build this phone is running (the commit it was built from). */
export const APP_VERSION = `${VERSION} (${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'})`

type Event = keyof UsageEvents
let counts: Partial<Record<Event, number>> = {}
let errors: string[] = []
let errorsThisSession = 0
let started = false
let lastFlush = 0

export function count(name: Event) {
  counts[name] = (counts[name] ?? 0) + 1
}

function noteError(message: string) {
  // A handful per session is plenty to spot a problem.
  if (errorsThisSession >= 5 || !message) return
  errorsThisSession++
  errors.push(message.slice(0, 200))
}

function flush() {
  lastFlush = Date.now()
  const report = { counts, errors, installed: isInstalled(), version: APP_VERSION }
  counts = {}
  errors = []
  track(report).catch(() => {
    // Offline: keep the counts for next time (errors are dropped).
    for (const [k, n] of Object.entries(report.counts)) counts[k as Event] = (counts[k as Event] ?? 0) + (n ?? 0)
  })
}

/** Start reporting, once the person is signed in and invited. */
export function startMetrics() {
  if (started || !serverAvailable) return
  started = true
  window.addEventListener('error', (e) => noteError(e.message))
  window.addEventListener('unhandledrejection', (e) =>
    noteError(e.reason instanceof Error ? e.reason.message : String(e.reason ?? '')),
  )
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush()
    // Opened again later (an installed app stays loaded): count today's visit.
    else if (Date.now() - lastFlush > 60 * 60 * 1000) flush()
  })
  setInterval(() => {
    if (Object.keys(counts).length || errors.length) flush()
  }, 60_000)
  flush()
}
