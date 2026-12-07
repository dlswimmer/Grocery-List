import { useEffect, useRef, useState } from 'react'

// The Web Speech API isn't in TypeScript's DOM types yet; just what we use.
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type RecognitionCtor = new () => Recognition

function ctor(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

/** Whether this browser can listen (Chrome, Safari, Edge; not Firefox). */
export const speechSupported = Boolean(ctor())

/**
 * Listen for one thing said. `heard` updates as words come in; `onDone` gets
 * the whole thing once they stop talking.
 */
export function useSpeech(onDone: (text: string) => void, onError: (message: string) => void) {
  const [listening, setListening] = useState(false)
  const [heard, setHeard] = useState('')
  const rec = useRef<Recognition | null>(null)
  const done = useRef(onDone)
  const failed = useRef(onError)
  useEffect(() => {
    done.current = onDone
    failed.current = onError
  })
  useEffect(() => () => rec.current?.abort(), [])

  const start = () => {
    const Ctor = ctor()
    if (!Ctor || rec.current) return
    const r = new Ctor()
    r.lang = navigator.language || 'en-US'
    r.interimResults = true
    r.continuous = false
    r.maxAlternatives = 1
    let text = ''
    r.onresult = (e) => {
      text = Array.from(e.results, (res) => res[0]?.transcript ?? '').join(' ')
      setHeard(text)
    }
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return
      failed.current(
        e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? 'Voice needs microphone access. Allow it in your browser settings, or use the mic on your keyboard.'
          : e.error === 'network'
            ? "Voice needs a connection here. The mic on your keyboard may still work."
            : "Couldn't hear that. Try again.",
      )
      text = ''
    }
    r.onend = () => {
      rec.current = null
      setListening(false)
      setHeard('')
      if (text.trim()) done.current(text.trim())
    }
    rec.current = r
    setHeard('')
    setListening(true)
    try {
      r.start()
    } catch {
      rec.current = null
      setListening(false)
    }
  }
  const stop = () => rec.current?.stop()
  return { listening, heard, start, stop }
}
