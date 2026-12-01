import type { PushState } from '../lib/push'

// The demo can't send notifications; the button explains that instead.
export async function pushState(): Promise<PushState> {
  return 'unsupported'
}
export async function enablePush(): Promise<PushState> {
  return 'unsupported'
}
export async function disablePush(): Promise<PushState> {
  return 'unsupported'
}
export async function sendHeadingOut(_listId: string, _store: string): Promise<number> {
  return 1
}
