// Tries the Kroger store search a few different ways and prints which ones
// Kroger's firewall lets through. Run from the repo folder:
//   node scripts/kroger-check.mjs
// It asks for the Kroger client secret (or reads KROGER_CLIENT_SECRET).
import https from 'node:https'
import readline from 'node:readline/promises'

const ID = 'dlswimmer-grocery-list-bbckvbx4'
const ZIP = process.argv[2] ?? '80921'
const secret =
  process.env.KROGER_CLIENT_SECRET ??
  (await readline.createInterface({ input: process.stdin, output: process.stdout }).question('Kroger secret: '))

/** Plain Node https request: only the headers we pass. */
function raw(method, url, headers, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method, headers }, (res) => {
      let data = ''
      res.on('data', (c) => (data += c))
      res.on('end', () => resolve({ status: res.statusCode, body: data }))
    })
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

const basic = Buffer.from(`${ID}:${secret.trim()}`).toString('base64')
const tok = await raw(
  'POST',
  'https://api.kroger.com/v1/connect/oauth2/token',
  { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
  'grant_type=client_credentials&scope=product.compact',
)
if (tok.status !== 200) {
  console.log('Sign-in failed:', tok.status, tok.body.slice(0, 200))
  process.exit(1)
}
const token = JSON.parse(tok.body).access_token
console.log('Sign-in: OK')

const url = `https://api.kroger.com/v1/locations?filter.zipCode.near=${ZIP}&filter.limit=3`
const show = (name, status, body) =>
  console.log(`${name.padEnd(34)} ${status} ${status === 200 ? 'OK' : /Access Denied/.test(body) ? 'Access Denied' : body.slice(0, 80)}`)

const UA = 'Mozilla/5.0 (compatible; GroceryList/1.0; +https://dlswimmer.web.app)'
for (const [name, headers] of [
  ['A  https, minimal headers', { Authorization: `Bearer ${token}`, Accept: 'application/json' }],
  ['B  https, app User-Agent', { Authorization: `Bearer ${token}`, Accept: 'application/json', 'User-Agent': UA }],
]) {
  const r = await raw('GET', url, headers)
  show(name, r.status, r.body)
}
for (const [name, headers] of [
  ['C  fetch, default headers', { Authorization: `Bearer ${token}` }],
  ['D  fetch, app User-Agent', { Authorization: `Bearer ${token}`, Accept: 'application/json', 'User-Agent': UA }],
]) {
  const r = await fetch(url, { headers })
  show(name, r.status, await r.text())
}
