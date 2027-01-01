import { useRef, useState } from 'react'

// Bot check for every sign-up and join form. People never see it:
// 1. A hidden box that only bots fill in (a "honeypot").
// 2. A short wait: a real person always takes at least a moment on the form, so a submit that
//    comes faster simply waits the rest of the time. Bots that post in a split second stand out.
// The server checks the same two things for new accounts (see the auth.users trigger).
export const BOT_MIN_MS = 1500
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function useBotCheck() {
  const start = useRef(Date.now())
  const [hp, setHp] = useState('')
  return {
    // Put <Honeypot {...bot.field} /> inside the form.
    field: { value: hp, onChange: (e) => setHp(e.target.value) },
    // True when the hidden box was filled in: pretend it worked and send nothing.
    isBot: () => hp.trim() !== '',
    // Waits out the rest of the minimum time, then returns what the server checks.
    ready: async () => {
      const left = BOT_MIN_MS - (Date.now() - start.current)
      if (left > 0) await sleep(left + 50)
      return { ms: Date.now() - start.current, hp: hp.trim() === '' ? '' : 'x', v: 1 }
    },
  }
}

export function Honeypot({ value, onChange }) {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' }}>
      <label>Leave this box empty<input type="text" name="hp_note" tabIndex={-1} autoComplete="off" value={value} onChange={onChange} /></label>
    </div>
  )
}

// The server turns away sign-ups without the check (for example an old copy of the page).
export function friendlyAuthError(err) {
  const m = String(err?.message || err || '')
  if (/database error saving new user|bot check/i.test(m)) return new Error('Please refresh this page and try again.')
  return err instanceof Error ? err : new Error(m || 'Something went wrong. Try again.')
}
