import { DEMO_EMAIL, reset } from './store'

export const firebaseConfigured = true
export const isDemo = true
export const currentEmail = () => DEMO_EMAIL
export async function signOutUser() {
  reset()
}
export async function signInWithGoogle(): Promise<string | null> {
  return null
}
