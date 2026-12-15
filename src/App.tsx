import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { firebaseConfigured, isDemo, signOutUser } from './lib/session'
import { useAuth } from './hooks/useAuth'
import { useLists } from './hooks/useFirestore'
import { createList, isInvited } from './lib/db'
import { ListMenu } from './components/ListMenu'
import { ListSettings } from './components/ListSettings'
import { ListView } from './components/ListView'
import { InstallTip } from './components/InstallTip'
import { requestInvite, serverAvailable } from './lib/server'
import { Welcome } from './components/Welcome'
import { UpdateBanner } from './components/WhatsNew'
import { SignIn } from './components/SignIn'
import { startMetrics } from './lib/metrics'
import { ConnectClaude } from './components/ConnectClaude'
import { pendingConnect } from './lib/connect'

const LAST_LIST = 'lastListId'

function readLast() {
  try {
    return localStorage.getItem(LAST_LIST)
  } catch {
    return null
  }
}

export default function App() {
  const { user, loading } = useAuth()
  const [connect, setConnect] = useState(pendingConnect)
  if (!firebaseConfigured) return <NotConfigured />
  if (loading) return <main className="center-screen muted">Loading…</main>
  if (!user) return <SignIn />
  if (connect) return <ConnectClaude user={user} r={connect} onDone={() => setConnect(null)} />
  return <Lists user={user} />
}

function Lists({ user }: { user: User }) {
  const { lists, error } = useLists(user.email)
  const [currentId, setCurrentId] = useState<string | null>(readLast)
  const [menuOpen, setMenuOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [soonCount, setSoonCount] = useState(0)
  useEffect(startMetrics, [])

  const current = lists?.find((l) => l.id === currentId) ?? lists?.[0] ?? null

  useEffect(() => {
    if (!current) return
    try {
      localStorage.setItem(LAST_LIST, current.id)
    } catch {
      /* private mode */
    }
  }, [current])

  const create = async (name: string, stores: string[] = []) => {
    const id = await createList(name, stores, user.uid, user.email ?? '')
    setCurrentId(id)
  }

  if (error) return <main className="center-screen error">{error}</main>
  if (!lists) return <main className="center-screen muted">Loading your lists…</main>
  if (!current) return <FirstList email={user.email ?? ''} onCreate={create} />

  return (
    <div className="app">
      <header className="topbar">
        <button className="list-title" onClick={() => setMenuOpen(true)} aria-label="Switch list">
          <span>{current.name}</span>
          <span aria-hidden>▾</span>
        </button>
        <button
          className="icon-btn menu-btn"
          onClick={() => setMoreOpen(true)}
          aria-label={soonCount ? `Menu, ${soonCount} pantry things to use soon` : 'Menu'}
        >
          ☰{soonCount > 0 && <span className="soon-count">{soonCount}</span>}
        </button>
      </header>
      {isDemo ? <DemoWelcome /> : <InstallTip />}
      {!isDemo && <Welcome />}
      <UpdateBanner />
      <main className="content">
        <ListView
          key={current.id}
          list={current}
          uid={user.uid}
          userName={(user.displayName ?? user.email ?? '').split(/[\s@]/)[0]}
          onManageStores={() => setSettingsOpen(true)}
          menuOpen={moreOpen}
          onCloseMenu={() => setMoreOpen(false)}
          onOpenLists={() => setMenuOpen(true)}
          onSoonCount={setSoonCount}
        />
      </main>
      {menuOpen && (
        <ListMenu
          lists={lists}
          uid={user.uid}
          currentId={current.id}
          onSelect={setCurrentId}
          onCreate={create}
          onClose={() => setMenuOpen(false)}
        />
      )}
      {settingsOpen && (
        <ListSettings
          list={current}
          uid={user.uid}
          email={user.email ?? ''}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  )
}

const COMMON_STORES = ['Costco', 'Walmart', 'Target', 'King Soopers', 'Safeway', 'Sprouts', "Trader Joe's", 'Whole Foods', 'Aldi', "Sam's Club"]

function FirstList({ email, onCreate }: { email: string; onCreate: (name: string, stores: string[]) => Promise<void> }) {
  const [name, setName] = useState('Groceries')
  const [stores, setStores] = useState<string[]>([])
  const [other, setOther] = useState('')
  const [asked, setAsked] = useState<string | null>(null)
  const [invited, setInvited] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    void isInvited(email).then(setInvited)
  }, [email])

  if (invited === null) return <main className="center-screen muted">Loading…</main>
  if (!invited) {
    return (
      <main className="center-screen">
        <h1>Invite only</h1>
        <p className="muted">
          This grocery list is invite only. Ask the app's admin to let in{' '}
          <strong>{email}</strong>. Lists shared with you show up here once you're in.
        </p>
        {serverAvailable && (
          <button
            className="btn primary"
            disabled={asked !== null}
            onClick={() =>
              void requestInvite().then(
                ({ status }) =>
                  setAsked(status === 'already-in' ? 'You are in now. Reload the page.' : "Asked. You'll get in once the admin approves."),
                (e: Error) => setAsked(e.message),
              )
            }
          >
            Ask for an invite
          </button>
        )}
        {asked && <p className="muted">{asked}</p>}
        <button className="btn" onClick={() => void signOutUser()}>
          Use a different account
        </button>
      </main>
    )
  }
  const toggle = (s: string) => setStores((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))
  return (
    <main className="center-screen">
      <h1>Start your first list</h1>
      <p className="muted">
        Or ask whoever made your shared list to add your email in its settings.
      </p>
      <form
        className="form first-list"
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          const all = [...stores, ...other.split(',').map((s) => s.trim()).filter(Boolean)]
          onCreate(name, all).catch((err: Error) => setError(err.message))
        }}
      >
        <label>
          List name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <span className="small">Where do you shop? Tap any that apply, or skip this. You can add stores later.</span>
        <div className="store-picker wrap">
          {COMMON_STORES.map((s) => (
            <button
              key={s}
              type="button"
              className={`chip ${stores.includes(s) ? 'on' : ''}`}
              aria-pressed={stores.includes(s)}
              onClick={() => toggle(s)}
            >
              {s}
            </button>
          ))}
        </div>
        <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Other stores (comma separated)" aria-label="Other stores" />
        <button className="btn primary" type="submit">
          Create list
        </button>
      </form>
      {error && <p className="error">{error}</p>}
    </main>
  )
}

function NotConfigured() {
  return (
    <main className="center-screen">
      <h1>Firebase isn't configured</h1>
      <p className="muted">
        Copy <code>.env.example</code> to <code>.env.local</code>, fill in your Firebase web app
        config, and restart. See the README for the full setup.
      </p>
    </main>
  )
}

function DemoWelcome() {
  const [open, setOpen] = useState(() => localStorageGet('demoWelcomeClosed') !== '1')
  if (!open) {
    return (
      <p className="demo-banner">
        Demo: David's phone is simulated, and changes stay in this browser.{' '}
        <button className="link small" onClick={() => setOpen(true)}>
          Tips
        </button>
      </p>
    )
  }
  return (
    <div className="demo-welcome">
      <strong>Our grocery list, on both phones</strong>
      <ul>
        <li>Tap the store you're at, and the list sorts itself by that store's aisles.</li>
        <li>Swipe an item (or tap its circle) to put it in the cart. Tap it for details, or to delete it.</li>
        <li>Type "2 milk", tap a Usual (a dot means you're about due), or paste a recipe link or its ingredients.</li>
        <li>What one of us adds shows up on the other's phone right away. Watch for David adding something.</li>
      </ul>
      <button
        className="btn small"
        onClick={() => {
          setOpen(false)
          try {
            localStorage.setItem('demoWelcomeClosed', '1')
          } catch {
            /* ignore */
          }
        }}
      >
        Got it
      </button>
    </div>
  )
}

function localStorageGet(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
