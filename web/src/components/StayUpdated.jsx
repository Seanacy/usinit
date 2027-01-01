import { useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Honeypot, useBotCheck } from '../lib/botcheck'

// "Stay updated": email only, no account. The email box uses the phone's autofill,
// so saved emails show above the keyboard and the person taps one.
export default function StayUpdated({ source, holderCode, className = '' }) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [state, setState] = useState('idle') // idle | saving | done
  const [err, setErr] = useState(null)
  const input = useRef(null)
  const bot = useBotCheck()

  function openBox() {
    setOpen(true)
    // Focus inside the tap itself so iPhones open the keyboard (and email suggestions) right away.
    input.current?.focus()
  }

  async function save(e) {
    e.preventDefault(); setErr(null); setState('saving')
    await bot.ready()
    if (bot.isBot()) { setState('done'); return }
    const { data, error } = await supabase.rpc('subscribe_updates', { p_email: email, p_source: source || null, p_holder: holderCode || null })
    if (error || !data?.ok) { setErr(data?.error || 'Something went wrong. Try again.'); setState('idle'); return }
    setState('done')
  }

  if (state === 'done') return (
    <div className={`card text-center ${className}`}>
      <p className="text-lg font-extrabold">You're in! 🧡</p>
      <p className="muted mt-1 text-sm">We'll email you updates on where your help goes.</p>
    </div>
  )

  return (
    <div className={`card space-y-3 text-left ${className}`}>
      {!open && (
        <button type="button" className="btn-outline w-full" onClick={openBox}>Stay updated</button>
      )}
      <form onSubmit={save} className="space-y-3" style={open ? undefined : { height: 0, overflow: 'hidden', margin: 0 }} aria-hidden={!open}>
        <Honeypot {...bot.field} />
        <p className="font-extrabold">See where your help goes</p>
        <label className="sr-only" htmlFor="stay-updated-email">Your email</label>
        <input
          id="stay-updated-email"
          ref={input}
          className="input"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="off"
          spellCheck="false"
          placeholder="Your email"
          required
          tabIndex={open ? 0 : -1}
          value={email}
          onFocus={() => setOpen(true)}
          onChange={(e) => setEmail(e.target.value)}
        />
        {err && <p className="text-sm font-bold text-red-600">{err}</p>}
        <button className="btn-orange w-full" disabled={state === 'saving'}>{state === 'saving' ? 'Saving…' : 'Keep me posted'}</button>
        <p className="muted text-xs">Just updates now and then. Unsubscribe anytime.</p>
      </form>
    </div>
  )
}
