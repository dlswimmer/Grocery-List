import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { allowedRedirect, pkceOk, redirectMatches, TOOLS } from './mcp.js'

describe('mcp oauth helpers', () => {
  it('only lets Claude register', () => {
    expect(allowedRedirect('https://claude.ai/api/mcp/auth_callback')).toBe(true)
    expect(allowedRedirect('https://claude.com/api/mcp/auth_callback')).toBe(true)
    expect(allowedRedirect('http://localhost:3118/callback')).toBe(true)
    expect(allowedRedirect('http://127.0.0.1/callback')).toBe(true)
    expect(allowedRedirect('https://evil.example/api/mcp/auth_callback')).toBe(false)
    expect(allowedRedirect('https://claude.ai/other')).toBe(false)
    expect(allowedRedirect('http://claude.ai/api/mcp/auth_callback')).toBe(false)
    expect(allowedRedirect('nonsense')).toBe(false)
  })

  it('matches loopback redirects on any port', () => {
    const reg = ['http://localhost/callback', 'https://claude.ai/api/mcp/auth_callback']
    expect(redirectMatches(reg, 'http://localhost:51234/callback')).toBe(true)
    expect(redirectMatches(reg, 'https://claude.ai/api/mcp/auth_callback')).toBe(true)
    expect(redirectMatches(reg, 'http://localhost:51234/other')).toBe(false)
    expect(redirectMatches(reg, 'http://127.0.0.1:51234/callback')).toBe(false)
  })

  it('checks PKCE S256', () => {
    const verifier = 'a'.repeat(50)
    const challenge = createHash('sha256').update(verifier).digest('base64url')
    expect(pkceOk(verifier, challenge)).toBe(true)
    expect(pkceOk('b'.repeat(50), challenge)).toBe(false)
    expect(pkceOk('short', createHash('sha256').update('short').digest('base64url'))).toBe(false)
  })

  it('offers the four tools', () => {
    expect(TOOLS.map((t) => t.name)).toEqual(['list_lists', 'read_list', 'add_items', 'remove_items'])
  })
})
