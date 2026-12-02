import { useCallback, useEffect, useState } from 'react'
import { adminDeclineRequest, adminInvite, adminRemoveUser, adminStats, type AdminStats } from '../lib/server'
import { appInviteText, shareText } from '../lib/install'
import { ConfirmButton } from './ConfirmButton'
import { Sheet } from './Sheet'

const ago = (t: number | null) => {
  if (!t) return 'never'
  const days = Math.floor((Date.now() - t) / 86_400_000)
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
}

/** For the app's admin: who's in, invite requests, and general usage. No list contents. */
export function AdminSheet({ onClose }: { onClose: () => void }) {
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [email, setEmail] = useState('')

  const load = useCallback(() => {
    adminStats().then(setStats, (e: Error) => setError(e.message))
  }, [])
  useEffect(load, [load])

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setError(null)
    try {
      await fn()
      setNote(done)
      load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const invite = async (who: string) => {
    await act(() => adminInvite(who), `${who} can sign in now.`)
    const how = await shareText(appInviteText(who, window.location.origin))
    if (how === 'copied') setNote(`${who} can sign in now. The invite text is copied for you to send.`)
  }

  const maxPhotos = Math.max(1, ...(stats?.photosByDay.map((d) => d.photos) ?? [1]))

  return (
    <Sheet title="Admin" onClose={onClose}>
      {error && <p className="error">{error}</p>}
      {note && <p className="muted small">{note}</p>}
      {!stats && !error && <p className="muted">Loading…</p>}
      {stats && (
        <div className="form admin">
          <div className="stat-row">
            <div className="stat">
              <strong>{stats.totals.users}</strong>
              <span>people</span>
            </div>
            <div className="stat">
              <strong>{stats.totals.lists}</strong>
              <span>lists</span>
            </div>
            <div className="stat">
              <strong>{stats.totals.items}</strong>
              <span>items</span>
            </div>
          </div>

          <h3>Photos read, last 14 days</h3>
          <div className="bars" aria-label="Photos read per day">
            {stats.photosByDay.map((d) => (
              <div key={d.day} className="bar" title={`${d.day}: ${d.photos}`}>
                <span style={{ height: `${(d.photos / maxPhotos) * 100}%` }} />
              </div>
            ))}
          </div>
          <p className="muted small">
            {stats.photosByDay.reduce((n, d) => n + d.photos, 0)} in total. Each saved key can read {stats.photoCap} a
            day.
          </p>

          {stats.requests.length > 0 && (
            <>
              <h3>Invite requests</h3>
              <ul className="members">
                {stats.requests.map((r) => (
                  <li key={r.email}>
                    <span>
                      {r.email}
                      <span className="muted small">
                        {' '}
                        {r.requestedBy === r.email ? 'asked for themselves' : `asked by ${r.requestedBy}`}
                        {r.note && ` · "${r.note}"`}
                      </span>
                    </span>
                    <span className="member-actions">
                      <button className="btn primary small" onClick={() => void invite(r.email)}>
                        Approve
                      </button>
                      <button
                        className="btn small"
                        onClick={() => void act(() => adminDeclineRequest(r.email), `Declined ${r.email}.`)}
                      >
                        Decline
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h3>People</h3>
          <ul className="members admin-users">
            {stats.users.map((u) => (
              <li key={u.email}>
                <span>
                  {u.email}
                  {u.admin && <span className="tag">admin</span>}
                  {u.disabled && <span className="tag">removed</span>}
                  <span className="muted small admin-meta">
                    Active {ago(u.lastActive)} · {u.listsOwned} own list{u.listsOwned === 1 ? '' : 's'}
                    {u.listsJoined > 0 && `, on ${u.listsJoined} shared`}
                    {u.hasKey && ' · has a Claude key'}
                    {u.photos30 > 0 && ` · ${u.photos30} photos this month`}
                  </span>
                </span>
                {!u.admin && (
                  <ConfirmButton
                    confirmLabel="Tap again to remove"
                    onConfirm={() =>
                      void act(() => adminRemoveUser(u.email), `${u.email} is removed and can't sign in any more.`)
                    }
                  >
                    Remove
                  </ConfirmButton>
                )}
              </li>
            ))}
          </ul>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              const who = email.trim().toLowerCase()
              if (!who) return
              setEmail('')
              void invite(who)
            }}
          >
            <h3>Invite someone</h3>
            <div className="row">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Their Google email"
                aria-label="Email to invite"
                autoCapitalize="off"
              />
              <button className="btn primary" type="submit">
                Invite
              </button>
            </div>
          </form>
          <p className="muted small">
            Removing someone takes them off every list, turns off their sign-in, and deletes their saved key. Lists
            they made stay with the other people on them.
          </p>
        </div>
      )}
    </Sheet>
  )
}
