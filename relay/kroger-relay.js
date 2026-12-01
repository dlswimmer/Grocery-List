/**
 * Cloudflare Worker that forwards Kroger store and product searches.
 *
 * Kroger's firewall refuses requests from Google Cloud (where the app's
 * Firebase Functions run), so the functions send searches through this relay.
 * It only forwards GET /v1/locations and /v1/products, and only for callers
 * that send the shared RELAY_KEY (set as a secret on the Worker and as
 * KROGER_RELAY_KEY in Firebase). The Kroger token comes from the caller; this
 * Worker never sees the Kroger client secret.
 */
export default {
  async fetch(request, env) {
    if (!env.RELAY_KEY || request.headers.get('x-relay-key') !== env.RELAY_KEY) {
      return new Response('Forbidden', { status: 403 })
    }
    const url = new URL(request.url)
    if (request.method !== 'GET' || !/^\/v1\/(locations|products)$/.test(url.pathname)) {
      return new Response('Not found', { status: 404 })
    }
    return fetch(`https://api.kroger.com${url.pathname}${url.search}`, {
      headers: {
        Authorization: request.headers.get('authorization') ?? '',
        Accept: 'application/json',
      },
    })
  },
}
