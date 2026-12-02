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
import { SignIn } from './components/SignIn'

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
  if (!firebaseConfigured) return <NotConfigured />
  if (loading) return <main className="center-screen muted">Loading…</main>
  if (!user) return <SignIn />
  return <Lists user={user} />
}

function Lists({ user }: { user: User }) {
  const { lists, error } = useLists(user.email)
  const [currentId, setCurrentId] = useState<string | null>(readLast)
  const [menuOpen, setMenuOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const current = lists?.find((l) => l.id === currentId) ?? lists?.[0] ?? null

  useEffect(() => {
    if (!current) return
    try {
      localStorage.setItem(LAST_LIST, current.id)
    } catch {
      /* private mode */
    }
  }, [current])

  const create = async (name: string) => {
    const id = await createList(name, [], user.uid, user.email ?? '')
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
        <button className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label="List settings and sharing">
          {current.memberEmails.length > 1 ? '👥' : '⚙︎'}
        </button>
      </header>
      {isDemo ? <DemoWelcome /> : <InstallTip />}
      <main className="content">
        <ListView
          key={current.id}
          list={current}
          uid={user.uid}
          userName={(user.displayName ?? user.email ?? '').split(/[\s@]/)[0]}
          onManageStores={() => setSettingsOpen(true)}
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

function FirstList({ email, onCreate }: { email: string; onCreate: (name: string) => Promise<void> }) {
  const [name, setName] = useState('Groceries')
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
          This grocery list is invite only. Ask someone who uses it to share a list with{' '}
          <strong>{email}</strong>. It shows up here as soon as they do.
        </p>
        <button className="btn" onClick={() => void signOutUser()}>
          Use a different Google account
        </button>
      </main>
    )
  }
  return (
    <main className="center-screen">
      <h1>Start your first list</h1>
      <p className="muted">
        Or ask whoever made your shared list to add your Google email in its settings.
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          onCreate(name).catch((err: Error) => setError(err.message))
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} aria-label="List name" />
        <button className="btn primary" type="submit">
          Create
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
        <li>Type "2 milk", tap a Usual (a dot means you're about due), or paste a recipe's ingredients.</li>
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
