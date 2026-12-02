import { useEffect, useState } from 'react'
import { canPromptInstall, isInstalled, isIos, onInstallChange, promptInstall } from '../lib/install'

const DISMISSED = 'installTipClosed'

function dismissed() {
  try {
    return localStorage.getItem(DISMISSED) === '1'
  } catch {
    return false
  }
}

/** When the app is open in a browser tab, suggest adding it to the home screen. */
export function InstallTip() {
  const [closed, setClosed] = useState(() => isInstalled() || dismissed())
  const [, rerender] = useState(0)
  useEffect(() => onInstallChange(() => rerender((n) => n + 1)), [])

  const canPrompt = canPromptInstall()
  const ios = isIos()
  if (closed || isInstalled() || (!canPrompt && !ios)) return null

  const close = () => {
    setClosed(true)
    try {
      localStorage.setItem(DISMISSED, '1')
    } catch {
      /* private mode: it just shows again next time */
    }
  }

  return (
    <div className="install-tip" role="note">
      {canPrompt ? (
        <>
          <span>Install the app for one-tap access and notifications.</span>
          <button className="btn primary small" onClick={() => void promptInstall()}>
            Install
          </button>
        </>
      ) : (
        <span>
          Add this to your home screen: tap <strong>Share</strong> <span aria-hidden>⬆︎</span>, then{' '}
          <strong>Add to Home Screen</strong>. Notifications need it.
        </span>
      )}
      <button className="icon-btn small" onClick={close} aria-label="Hide this tip">
        ✕
      </button>
    </div>
  )
}
