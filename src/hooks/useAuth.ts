import { useEffect, useState } from 'react'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { auth } from '../firebase'

/** What the app needs to know about who's signed in. */
export type Me = Pick<User, 'uid' | 'email' | 'displayName'>

const LAST_USER = 'signedInAs'

function remembered(): Me | null {
  try {
    const me = JSON.parse(localStorage.getItem(LAST_USER) ?? 'null') as Me | null
    return me && typeof me.uid === 'string' ? me : null
  } catch {
    return null
  }
}

function remember(me: Me | null) {
  try {
    if (me) localStorage.setItem(LAST_USER, JSON.stringify({ uid: me.uid, email: me.email, displayName: me.displayName }))
    else localStorage.removeItem(LAST_USER)
  } catch {
    /* private mode: just waits for sign-in to load, as before */
  }
}

/**
 * Who's signed in. On opening, Firebase checks the account with Google before
 * saying who it is, and with one bar of signal in a store that can take half a
 * minute. So whoever was signed in on this phone last is shown straight away,
 * and the list loads from the phone's copy meanwhile. If the check finds they
 * were signed out, the sign-in screen comes up then.
 */
export function useAuth() {
  const [user, setUser] = useState<Me | null>(remembered)
  const [loading, setLoading] = useState(() => !remembered())
  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        remember(u)
        setUser(u)
        setLoading(false)
      }),
    [],
  )
  return { user, loading }
}
