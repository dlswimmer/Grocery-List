/**
 * "Grocery List" connector for Claude: a remote MCP server, so anyone in the
 * app can add Claude's suggestions (say, a recipe's ingredients) to their own
 * lists, signed in as themselves.
 *
 * Served through Hosting at https://groceries.dlswimmer.com:
 *   /mcp                                       MCP (Streamable HTTP, JSON responses, stateless)
 *   /.well-known/oauth-protected-resource      where to sign in (RFC 9728)
 *   /.well-known/oauth-authorization-server    the sign-in server (RFC 8414)
 *   /oauth/register | /oauth/authorize | /oauth/token   OAuth 2.1 (DCR, PKCE S256)
 *
 * Sign-in: /oauth/authorize sends the person to /connect in the app, where they
 * sign in as usual and tap Allow; the app then calls `mcpConsent`, which issues
 * a one-time code for Claude. Tokens are random strings stored hashed in
 * Firestore (mcpTokens), so nothing secret is needed on the server. Every call
 * checks the person is still in allowedUsers and only touches lists they're a
 * member of, like firestore.rules.
 */
import { createHash, randomBytes } from 'node:crypto'
import { HttpsError, onCall, onRequest, type Request } from 'firebase-functions/https'
import { FieldValue, getFirestore, type DocumentReference } from 'firebase-admin/firestore'
import { describePlan, planAdd } from '../../src/lib/addLines'
import { itemKey } from '../../src/lib/text'

const ACCESS_TTL = 60 * 60 // seconds
const REFRESH_TTL = 180 * 24 * 60 * 60
const CODE_TTL = 5 * 60
const REQUEST_TTL = 15 * 60
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

const db = () => getFirestore()
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const randomToken = () => randomBytes(32).toString('base64url')
const now = () => Date.now()

// ---------- OAuth ----------

/** Claude's hosted callback, or a loopback address on any port (Claude Code). */
export function allowedRedirect(uri: string): boolean {
  let u: URL
  try {
    u = new URL(uri)
  } catch {
    return false
  }
  if (u.protocol === 'https:') return ['claude.ai', 'claude.com'].includes(u.hostname) && u.pathname === '/api/mcp/auth_callback'
  return u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
}

/** Does `uri` match one the client registered? Loopback ports may differ (RFC 8252 §7.3). */
export function redirectMatches(registered: string[], uri: string): boolean {
  if (registered.includes(uri)) return true
  let u: URL
  try {
    u = new URL(uri)
  } catch {
    return false
  }
  if (u.protocol !== 'http:') return false
  return registered.some((r) => {
    try {
      const v = new URL(r)
      return v.protocol === 'http:' && v.hostname === u.hostname && v.pathname === u.pathname && v.search === u.search
    } catch {
      return false
    }
  })
}

export function pkceOk(verifier: string, challenge: string): boolean {
  return typeof verifier === 'string' && verifier.length >= 43 && createHash('sha256').update(verifier).digest('base64url') === challenge
}

interface TokenDoc {
  kind: 'code' | 'access' | 'refresh'
  uid: string
  email: string
  name: string
  clientId: string
  expiresAt: number
  redirectUri?: string
  codeChallenge?: string
  scope?: string
}

async function issueTokens(t: Omit<TokenDoc, 'kind' | 'expiresAt'>) {
  const access = randomToken()
  const refresh = randomToken()
  const base = { uid: t.uid, email: t.email, name: t.name, clientId: t.clientId, scope: t.scope ?? 'lists' }
  const batch = db().batch()
  batch.set(db().collection('mcpTokens').doc(sha(access)), { ...base, kind: 'access', expiresAt: now() + ACCESS_TTL * 1000 })
  batch.set(db().collection('mcpTokens').doc(sha(refresh)), { ...base, kind: 'refresh', expiresAt: now() + REFRESH_TTL * 1000 })
  await batch.commit()
  return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL, refresh_token: refresh, scope: base.scope }
}

const isInvited = async (email: string) => (await db().collection('allowedUsers').doc(email).get()).exists

function baseUrl(req: Request): string {
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim()
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
  return `${local ? 'http' : 'https'}://${host}`
}

function metadata(base: string) {
  return {
    resource: {
      resource: `${base}/mcp`,
      authorization_servers: [base],
      scopes_supported: ['lists'],
      bearer_methods_supported: ['header'],
      resource_name: 'Grocery List',
    },
    server: {
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      registration_endpoint: `${base}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['lists', 'offline_access'],
    },
  }
}

type Res = Parameters<Parameters<typeof onRequest>[0]>[1]

function oauthError(res: Res, status: number, error: string, description: string) {
  res.status(status).json({ error, error_description: description })
}

async function register(req: Request, res: Res) {
  const body = (req.body ?? {}) as { redirect_uris?: unknown; client_name?: unknown }
  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.filter((u): u is string => typeof u === 'string') : []
  if (!uris.length || uris.length > 10 || !uris.every(allowedRedirect)) {
    return oauthError(res, 400, 'invalid_redirect_uri', 'This server only works with Claude.')
  }
  const clientName = typeof body.client_name === 'string' ? body.client_name.slice(0, 80) : 'Claude'
  const ref = db().collection('mcpClients').doc()
  await ref.set({ redirectUris: uris, name: clientName, createdAt: now() })
  res.status(201).json({
    client_id: ref.id,
    client_id_issued_at: Math.floor(now() / 1000),
    client_name: clientName,
    redirect_uris: uris,
    token_endpoint_auth_method: 'none',
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
  })
}

async function authorize(req: Request, res: Res, base: string) {
  const q = req.query as Record<string, string | undefined>
  const client = q.client_id ? await db().collection('mcpClients').doc(q.client_id).get() : null
  const uris = (client?.data()?.redirectUris as string[] | undefined) ?? []
  if (!client?.exists || !q.redirect_uri || !redirectMatches(uris, q.redirect_uri)) {
    res.status(400).type('text/plain').send('Unknown app or return address. Remove the connector in Claude and add it again.')
    return
  }
  const back = (params: Record<string, string>) => {
    const u = new URL(q.redirect_uri!)
    for (const [k, v] of Object.entries({ ...params, ...(q.state ? { state: q.state } : {}) })) u.searchParams.set(k, v)
    res.redirect(302, u.toString())
  }
  if (q.response_type !== 'code') return back({ error: 'unsupported_response_type' })
  if (!q.code_challenge || q.code_challenge_method !== 'S256') {
    return back({ error: 'invalid_request', error_description: 'PKCE with S256 is required.' })
  }
  const ref = db().collection('mcpAuth').doc(randomToken())
  await ref.set({
    clientId: client.id,
    clientName: client.data()?.name ?? 'Claude',
    redirectUri: q.redirect_uri,
    state: q.state ?? '',
    codeChallenge: q.code_challenge,
    scope: q.scope ?? 'lists',
    expiresAt: now() + REQUEST_TTL * 1000,
  })
  res.redirect(302, `${base}/connect?r=${encodeURIComponent(ref.id)}`)
}

async function token(req: Request, res: Res) {
  res.set('Cache-Control', 'no-store')
  const b = (req.body ?? {}) as Record<string, string | undefined>
  if (b.grant_type === 'authorization_code') {
    if (!b.code) return oauthError(res, 400, 'invalid_request', 'Missing code.')
    const ref = db().collection('mcpTokens').doc(sha(b.code))
    const code = await db().runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (snap.exists) tx.delete(ref) // one use only
      return snap.data() as TokenDoc | undefined
    })
    if (
      !code ||
      code.kind !== 'code' ||
      code.expiresAt < now() ||
      code.clientId !== b.client_id ||
      code.redirectUri !== b.redirect_uri ||
      !pkceOk(b.code_verifier ?? '', code.codeChallenge ?? '')
    ) {
      return oauthError(res, 400, 'invalid_grant', 'The sign-in code is wrong or expired. Try connecting again.')
    }
    res.json(await issueTokens(code))
    return
  }
  if (b.grant_type === 'refresh_token') {
    if (!b.refresh_token) return oauthError(res, 400, 'invalid_request', 'Missing refresh_token.')
    const ref = db().collection('mcpTokens').doc(sha(b.refresh_token))
    const old = await db().runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (snap.exists) tx.delete(ref) // rotate: each refresh token works once
      return snap.data() as TokenDoc | undefined
    })
    if (!old || old.kind !== 'refresh' || old.expiresAt < now() || (b.client_id && b.client_id !== old.clientId)) {
      return oauthError(res, 400, 'invalid_grant', 'Sign in again.')
    }
    if (!(await isInvited(old.email))) return oauthError(res, 400, 'invalid_grant', 'No longer invited to the app.')
    res.json(await issueTokens(old))
    return
  }
  oauthError(res, 400, 'unsupported_grant_type', 'Only authorization_code and refresh_token.')
}

/**
 * Called by the app's /connect page once the person is signed in:
 * `info` says who's asking, `allow` returns where to send them back with a
 * code, `deny` returns where to send them back with an error.
 */
export const mcpConsent = onCall(async (req) => {
  const email = req.auth?.token.email?.toLowerCase()
  if (!email || req.auth?.token.email_verified !== true) throw new HttpsError('unauthenticated', 'Sign in first.')
  const { r, action } = (req.data ?? {}) as { r?: string; action?: string }
  if (typeof r !== 'string' || !r) throw new HttpsError('invalid-argument', 'Missing request.')
  const ref = db().collection('mcpAuth').doc(r)
  const snap = await ref.get()
  const ask = snap.data()
  if (!ask || ask.expiresAt < now()) {
    throw new HttpsError('not-found', 'This connect link has expired. Start again from Claude.')
  }
  const back = (params: Record<string, string>) => {
    const u = new URL(ask.redirectUri)
    for (const [k, v] of Object.entries({ ...params, ...(ask.state ? { state: ask.state } : {}) })) u.searchParams.set(k, v)
    return u.toString()
  }
  if (action === 'info') return { clientName: ask.clientName as string, redirectHost: new URL(ask.redirectUri).host }
  if (action === 'deny') {
    await ref.delete()
    return { redirect: back({ error: 'access_denied' }) }
  }
  if (action !== 'allow') throw new HttpsError('invalid-argument', 'Unknown action.')
  if (!(await isInvited(email))) throw new HttpsError('permission-denied', 'This app is invite only.')
  const code = randomToken()
  const name = String(req.auth?.token.name ?? email).split(/[\s@]/)[0]
  await db().collection('mcpTokens').doc(sha(code)).set({
    kind: 'code',
    uid: req.auth!.uid,
    email,
    name,
    clientId: ask.clientId,
    redirectUri: ask.redirectUri,
    codeChallenge: ask.codeChallenge,
    scope: ask.scope,
    expiresAt: now() + CODE_TTL * 1000,
  } satisfies TokenDoc)
  await ref.delete()
  return { redirect: back({ code }) }
})

// ---------- MCP ----------

interface Caller {
  uid: string
  email: string
  name: string
}

async function caller(req: Request): Promise<Caller | null> {
  const m = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization ?? ''))
  if (!m) return null
  const t = (await db().collection('mcpTokens').doc(sha(m[1])).get()).data() as TokenDoc | undefined
  if (!t || t.kind !== 'access' || t.expiresAt < now()) return null
  if (!(await isInvited(t.email))) return null
  return { uid: t.uid, email: t.email, name: t.name }
}

const LIST_ARG = {
  type: 'string',
  description: "Which list, by name or id. Leave out if the person has only one list.",
}

export const TOOLS = [
  {
    name: 'list_lists',
    title: 'Your grocery lists',
    description: 'The grocery lists this person can see, with their stores and how many items are left to get.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'read_list',
    title: 'Read a grocery list',
    description: "What's on a grocery list, by section, and what's already in the cart.",
    inputSchema: { type: 'object', properties: { list: LIST_ARG } },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'add_items',
    title: 'Add to the grocery list',
    description:
      'Add items to a grocery list. Each entry is one item as you\'d buy it, with an optional quantity first ("2 cans no-salt-added black beans", "1 lb 99% lean ground beef", "Cento crushed San Marzano tomatoes", "milk"). Only the quantity and unit are taken off; brand and qualifiers stay in the name, and the section is filled in. Items already on the list are skipped, and ones in the cart are put back. Write shopping names, not recipe prep ("onions", not "finely chopped onions"). Only add what the person asked for.',
    inputSchema: {
      type: 'object',
      properties: {
        items: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 60, description: 'One item per entry.' },
        list: LIST_ARG,
        store: { type: 'string', description: 'Only buy these at this store (one of the list\'s stores). Usually leave out.' },
        note: { type: 'string', description: 'Short note on each new item, e.g. "for tacos".' },
      },
      required: ['items'],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  },
  {
    name: 'remove_items',
    title: 'Remove from the grocery list',
    description: 'Take items off a grocery list (ones not yet in the cart), by name. Use it to undo a mistaken add.',
    inputSchema: {
      type: 'object',
      properties: {
        items: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 60 },
        list: LIST_ARG,
      },
      required: ['items'],
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  },
] as const

class ToolError extends Error {}

async function myLists(who: Caller) {
  const snap = await db().collection('lists').where('memberEmails', 'array-contains', who.email).get()
  return snap.docs
}

async function pickList(who: Caller, want: unknown) {
  const lists = await myLists(who)
  if (!lists.length) throw new ToolError("You don't have any grocery lists yet. Make one in the app first.")
  const names = lists.map((d) => `"${d.data().name}"`).join(', ')
  if (typeof want !== 'string' || !want.trim()) {
    if (lists.length === 1) return lists[0]
    throw new ToolError(`You have more than one list (${names}). Say which one with "list".`)
  }
  const w = want.trim().toLowerCase()
  const exact = lists.filter((d) => d.id.toLowerCase() === w || String(d.data().name).toLowerCase() === w)
  const fits = exact.length ? exact : lists.filter((d) => String(d.data().name).toLowerCase().includes(w))
  if (fits.length === 1) return fits[0]
  throw new ToolError(fits.length ? `More than one list fits "${want}": ${names}.` : `No list called "${want}". Your lists: ${names}.`)
}

const strings = (v: unknown, max = 60) =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s.trim() !== '').map((s) => s.slice(0, 200)).slice(0, max) : []

async function runTool(who: Caller, name: string, args: Record<string, unknown>): Promise<string> {
  if (name === 'list_lists') {
    const lists = await myLists(who)
    if (!lists.length) return "You don't have any grocery lists yet."
    const lines = await Promise.all(
      lists.map(async (d) => {
        const l = d.data()
        const left = (await d.ref.collection('items').where('checked', '==', false).count().get()).data().count
        return `- ${l.name} (id ${d.id}): ${left} to get${l.stores?.length ? `; stores: ${l.stores.join(', ')}` : ''}${l.memberEmails?.length > 1 ? '; shared' : ''}`
      }),
    )
    return lines.join('\n')
  }
  if (name === 'read_list') {
    const list = await pickList(who, args.list)
    const items = (await list.ref.collection('items').get()).docs.map((d) => d.data())
    const open = items.filter((i) => !i.checked).sort((a, b) => String(a.category).localeCompare(b.category) || String(a.name).localeCompare(b.name))
    const cart = items.filter((i) => i.checked).map((i) => i.name)
    const out = [`${list.data().name}${list.data().stores?.length ? ` (stores: ${list.data().stores.join(', ')})` : ''}`]
    if (!open.length) out.push('Nothing left to get.')
    let cat = ''
    for (const i of open) {
      if (i.category !== cat) out.push(`\n${(cat = i.category || 'Other')}:`)
      const bits = [i.store && `${i.store} only`, i.note].filter(Boolean).join(', ')
      out.push(`- ${i.quantity ? `${i.quantity} ` : ''}${i.name}${bits ? ` (${bits})` : ''}`)
    }
    if (cart.length) out.push(`\nIn the cart: ${cart.join(', ')}`)
    return out.join('\n')
  }
  if (name === 'add_items') {
    const lines = strings(args.items)
    if (!lines.length) throw new ToolError('Give at least one item.')
    const list = await pickList(who, args.list)
    const l = list.data()
    const [itemSnap, catalogSnap] = await Promise.all([list.ref.collection('items').get(), list.ref.collection('catalog').get()])
    const store = typeof args.store === 'string' ? args.store.trim() : ''
    const onlyAt = store ? ((l.stores ?? []) as string[]).find((s) => itemKey(s) === itemKey(store)) ?? store.slice(0, 40) : ''
    const note = typeof args.note === 'string' ? args.note.trim().slice(0, 200) : ''
    const plan = planAdd(
      lines,
      itemSnap.docs.map((d) => ({ id: d.id, name: d.data().name, checked: Boolean(d.data().checked), quantity: d.data().quantity })),
      catalogSnap.docs.map((d) => d.data()),
      { onlyAt },
    )
    const batch = db().batch()
    for (const b of plan.moveBack) {
      batch.update(list.ref.collection('items').doc(b.id), { checked: false, checkedAt: null, ...(b.quantity ? { quantity: b.quantity } : {}) })
    }
    for (const m of plan.add) {
      batch.set(list.ref.collection('items').doc(), {
        name: m.name.slice(0, 100),
        category: m.category,
        store: m.store,
        aisle: '',
        quantity: m.quantity.slice(0, 40),
        note,
        checked: false,
        addedBy: who.uid,
        addedByName: `${who.name} via Claude`,
        price: m.price ?? null,
        barcode: null,
        createdAt: FieldValue.serverTimestamp(),
        checkedAt: null,
      })
      const k = itemKey(m.name)
      batch.set(
        list.ref.collection('catalog').doc(k),
        { key: k, name: m.name, category: m.category, store: m.store, useCount: FieldValue.increment(1), lastUsed: FieldValue.serverTimestamp() },
        { merge: true },
      )
    }
    if (plan.add.length || plan.moveBack.length) await batch.commit()
    return describePlan(l.name, plan)
  }
  if (name === 'remove_items') {
    const keys = new Set(strings(args.items).map(itemKey))
    const list = await pickList(who, args.list)
    const snap = await list.ref.collection('items').get()
    const hits = snap.docs.filter((d) => !d.data().checked && keys.has(itemKey(d.data().name)))
    const batch = db().batch()
    hits.forEach((d) => batch.delete(d.ref as DocumentReference))
    if (hits.length) await batch.commit()
    return hits.length ? `Removed from ${list.data().name}: ${hits.map((d) => d.data().name).join(', ')}` : 'None of those were on the list.'
  }
  throw new ToolError(`Unknown tool ${name}`)
}

interface RpcRequest {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: Record<string, unknown>
}

const INSTRUCTIONS =
  "Grocery List: the person's shared grocery lists. Use add_items when they ask to put things on their list (for example a recipe's ingredients), one item per entry. Say what was added and what was already there."

async function rpc(who: Caller, m: RpcRequest): Promise<object | null> {
  const ok = (result: object) => ({ jsonrpc: '2.0', id: m.id ?? null, result })
  const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } })
  if (m.id === undefined) return null // a notification
  switch (m.method) {
    case 'initialize': {
      const asked = String(m.params?.protocolVersion ?? '')
      return ok({
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'grocery-list', title: 'Grocery List', version: '1.0.0' },
        instructions: INSTRUCTIONS,
      })
    }
    case 'ping':
      return ok({})
    case 'tools/list':
      return ok({ tools: TOOLS })
    case 'tools/call': {
      const name = String(m.params?.name ?? '')
      const args = (m.params?.arguments ?? {}) as Record<string, unknown>
      if (!TOOLS.some((t) => t.name === name)) return fail(-32602, `Unknown tool ${name}`)
      try {
        return ok({ content: [{ type: 'text', text: await runTool(who, name, args) }] })
      } catch (e) {
        if (e instanceof ToolError) return ok({ content: [{ type: 'text', text: e.message }], isError: true })
        console.error('mcp tool failed', name, e)
        return ok({ content: [{ type: 'text', text: 'Something went wrong on the grocery list server.' }], isError: true })
      }
    }
    default:
      return fail(-32601, `Method not found: ${m.method}`)
  }
}

export const mcp = onRequest({ cors: false, timeoutSeconds: 30 }, async (req, res) => {
  const base = baseUrl(req)
  const meta = metadata(base)
  const path = req.path.replace(/\/+$/, '') || '/'
  res.set('Cache-Control', 'no-store')
  try {
    if (path.startsWith('/.well-known/oauth-protected-resource')) {
      res.json(meta.resource)
      return
    }
    if (path.startsWith('/.well-known/oauth-authorization-server') || path.startsWith('/.well-known/openid-configuration')) {
      res.json(meta.server)
      return
    }
    if (path === '/oauth/register' && req.method === 'POST') return await register(req, res)
    if (path === '/oauth/authorize' && req.method === 'GET') return await authorize(req, res, base)
    if (path === '/oauth/token' && req.method === 'POST') return await token(req, res)
    if (path === '/mcp') {
      if (req.method !== 'POST') {
        res.set('Allow', 'POST').status(405).send('Method not allowed')
        return
      }
      const who = await caller(req)
      if (!who) {
        res
          .set('WWW-Authenticate', `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource", scope="lists"`)
          .status(401)
          .json({ error: 'invalid_token', error_description: 'Sign in to Grocery List.' })
        return
      }
      const body = req.body as RpcRequest | RpcRequest[]
      if (Array.isArray(body)) {
        const out = (await Promise.all(body.map((m) => rpc(who, m)))).filter(Boolean)
        if (out.length) res.json(out)
        else res.status(202).end()
        return
      }
      if (!body || typeof body !== 'object') {
        res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
        return
      }
      const out = await rpc(who, body)
      if (out) res.json(out)
      else res.status(202).end()
      return
    }
    res.status(404).send('Not found')
  } catch (e) {
    console.error('mcp request failed', path, e)
    res.status(500).json({ error: 'server_error' })
  }
})
