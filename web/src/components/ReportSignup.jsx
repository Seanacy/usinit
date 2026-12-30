import { useState } from 'react'
import { supabase } from '../lib/supabase'

// Free Local Impact Report sign up: one tap for who you are + an email. Clear opt in line.
const KINDS = [
  ['resident', 'Resident'],
  ['business', 'Local business'],
  ['nonprofit', 'Nonprofit'],
]

export default function ReportSignup({ source = 'home', className = '' }) {
  const [kind, setKind] = useState('')
  const [email, setEmail] = useState('')
  const [state, setState] = useState('idle')
  const [err, setErr] = useState(null)

  async function save(e) {
    e.preventDefault(); setErr(null)
    if (!kind) { setErr('Tap who you are first.'); return }
    setState('saving')
    const { data, error } = await supabase.rpc('subscribe_report', { p_email: email, p_kind: kind, p_source: source })
    if (error || !data?.ok) { setErr(data?.error || 'Something went wrong. Try again.'); setState('idle'); return }
    setState('done')
  }

  if (state === 'done') return (
    <div className={`card text-center ${className}`}>
      <p className="text-lg font-extrabold">You're in! 🧡</p>
      <p className="muted mt-1 text-sm">Check your email. Your first report is on its way, then one every two weeks.</p>
    </div>
  )

  return (
    <form onSubmit={save} className={`card space-y-3 text-left ${className}`}>
      <h2 className="h2">Free Local Impact Report</h2>
      <p className="muted">Every two weeks: how many scans, how many scanners, and which areas of Minneapolis are helping unsheltered locals earn. Real numbers, short and simple.</p>
      <p className="text-sm font-bold">I am a:</p>
      <div className="grid grid-cols-3 gap-2">
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
            className={kind === k ? 'btn-orange px-2 py-2 text-sm' : 'btn-outline px-2 py-2 text-sm'}>{label}</button>
        ))}
      </div>
      <label className="sr-only" htmlFor="report-email">Your email</label>
      <input id="report-email" className="input" type="email" name="email" autoComplete="email" inputMode="email"
        autoCapitalize="off" spellCheck="false" placeholder="Your email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      {err && <p className="text-sm font-bold text-red-600">{err}</p>}
      <button className="btn-orange w-full" disabled={state === 'saving'}>{state === 'saving' ? 'Saving…' : 'Send me the report'}</button>
      <p className="muted text-xs">By tapping the button you agree to get the Local Impact Report by email every two weeks. Nothing else. Unsubscribe in one click.</p>
    </form>
  )
}
