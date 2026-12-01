import type { User } from 'firebase/auth'
import { DEMO_EMAIL, DEMO_UID } from './store'

const user = { uid: DEMO_UID, email: DEMO_EMAIL, displayName: 'You' } as User

export function useAuth() {
  return { user, loading: false }
}
