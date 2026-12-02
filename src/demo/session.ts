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
export async function sendSignInLink(_email: string): Promise<string | null> {
  return null
}
export const pendingLinkEmail = () => ''
export const isSignInLink = (_url: string) => false
export async function finishSignInLink(_email: string, _url: string): Promise<string | null> {
  return null
}
