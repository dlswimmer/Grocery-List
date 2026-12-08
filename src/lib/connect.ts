/** Claude connector sign-in: the pending /connect request. */
const PENDING = 'connectRequest'

/**
 * The connect request in the URL (/connect?r=…), remembered so it survives
 * signing in (an email link comes back to the app's home page).
 */
export function pendingConnect(): string | null {
  try {
    const fromUrl = window.location.pathname === '/connect' ? new URLSearchParams(window.location.search).get('r') : null
    if (fromUrl) {
      localStorage.setItem(PENDING, JSON.stringify({ r: fromUrl, at: Date.now() }))
      return fromUrl
    }
    const saved = JSON.parse(localStorage.getItem(PENDING) ?? 'null') as { r: string; at: number } | null
    return saved && Date.now() - saved.at < 15 * 60 * 1000 ? saved.r : null
  } catch {
    return null
  }
}

export function forgetConnect() {
  try {
    localStorage.removeItem(PENDING)
  } catch {
    /* private mode */
  }
}
