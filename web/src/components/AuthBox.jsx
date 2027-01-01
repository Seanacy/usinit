import { useEffect, useState } from 'react'
import { supabase, SUPABASE_URL, KEY as ANON_KEY } from '../lib/supabase'
import { Notice } from './Layout'
import { Honeypot, friendlyAuthError, useBotCheck } from '../lib/botcheck'

export default function AuthBox({ title = 'Log in or sign up', intro, redirectPath, allowSignup = true, role, startMode, simple = false, noPhone = false }) {
  const [mode, setMode] = useState(startMode || (allowSignup ? 'signup' : 'login'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const bot = useBotCheck()
  const base = redirectPath || window.location.pathname
  const redirect = window.location.origin + base + (base.includes('?') ? '&' : '?') + 'confirmed=1'

  // A confirm link that was already used or is too old lands here with an error in the address.
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    if (h.get('error_code')) {
      setMode('login')
      setMsg({ kind: 'error', text: h.get('error_code') === 'otp_expired'
        ? 'That email link was already used or is too old. If you already confirmed, just log in below.'
        : 'That email link did not work. Log in below, or sign up again.' })
      window.history.replaceState(null, '', window.location.pathname)
    }
  }, [])

  const [phone, setPhone] = useState('')
  async function textRequest() {
    if (phone.replace(/[^0-9]/g, '').length < 10) return setMsg({ kind: 'error', text: 'Type the 10-digit phone number on your account.' })
    setBusy(true)
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/text-link-request`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON_KEY }, body: JSON.stringify({ phone }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Something went wrong. Try again.')
      setMsg({ kind: 'ok', text: 'Got it! If that number is on an account, Us In It will text you a sign-in link soon. It can take a little while. Tap the link when it comes.' })
    } catch (err) { setMsg({ kind: 'error', text: err.message }) } finally { setBusy(false) }
  }

  // Phone number + password (for holders who signed up with a phone).
  async function phoneLogin() {
    if (!password) return setMsg({ kind: 'error', text: 'Type your password.' })
    setBusy(true)
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/phone-login`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON_KEY }, body: JSON.stringify({ phone: email, password }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok || !j.ok) throw new Error(j.error || 'Something went wrong. Try again.')
      const { error } = await supabase.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token })
      if (error) throw error
    } catch (err) { setMsg({ kind: 'error', text: err.message }) } finally { setBusy(false) }
  }

  async function submit(e) {
    e.preventDefault()
    setMsg(null)
    if (mode === 'text') return textRequest()
    if (!noPhone && mode === 'login' && !email.includes('@') && email.replace(/[^0-9]/g, '').length >= 10) return phoneLogin()
    if (!email.includes('@')) return setMsg({ kind: 'error', text: mode === 'login' && !noPhone ? 'Type your email, or the 10-digit phone number on your account.' : 'Enter a real email address.' })
    if (!['reset', 'link'].includes(mode) && password.length < 8) return setMsg({ kind: 'error', text: 'Password needs at least 8 characters.' })
    setBusy(true)
    try {
      if (mode === 'signup') {
        const okMsg = 'Almost done! Check your email (look in Spam too) and tap the link to confirm. It will bring you right back here, logged in.'
        const bc = await bot.ready()
        if (bot.isBot()) return setMsg({ kind: 'ok', text: okMsg })
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirect, data: role ? { role, bc } : { bc } } })
        if (error) throw friendlyAuthError(error)
        // Email already has an account: Supabase sends no email and returns a user with no identities.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setPassword('')
          setMode('login')
          return setMsg({ kind: 'error', text: 'You already have an account with this email. No new email was sent. Type your password below and tap Log in. If you forgot it, tap "Forgot your password?".' })
        }
        if (!data.session) setMsg({ kind: 'ok', text: okMsg })
      } else if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'link') {
        // Sign in with just an email: we email a one-time link. Only for accounts that already exist.
        const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + '/account' } })
        if (error && !/not found|signups not allowed/i.test(error.message)) throw error
        setMsg({ kind: 'ok', text: 'If that email has an account, a sign-in link is on its way. Open your email on this phone and tap the link. Look in Spam too.' })
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/reset' })
        if (error) throw error
        setMsg({ kind: 'ok', text: 'If that email has an account, a reset link is on its way.' })
      }
    } catch (err) {
      setMsg({ kind: 'error', text: err.message || 'Something went wrong. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card mx-auto w-full max-w-md">
      <h1 className="h2 mb-1">{mode === 'reset' ? 'Reset your password' : mode === 'link' ? 'Sign in with your email' : mode === 'text' ? 'Sign in with your phone' : title}</h1>
      {intro && !['reset', 'link', 'text'].includes(mode) && <p className="muted mb-4">{intro}</p>}
      {mode === 'text' && <p className="muted mb-4">For accounts made with a phone number. Type it below and we'll text you a sign-in link.</p>}
      {mode === 'link' && <p className="muted mb-4">No password needed. We'll email you a link that signs you in.</p>}
      {allowSignup && !simple && !['reset', 'link', 'text'].includes(mode) && (
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setMode('signup')} className={mode === 'signup' ? 'btn-black' : 'btn-outline'}>Sign up</button>
          <button type="button" onClick={() => setMode('login')} className={mode === 'login' ? 'btn-black' : 'btn-outline'}>Log in</button>
        </div>
      )}
      <form onSubmit={submit} className="space-y-3">
        <Honeypot {...bot.field} />
        {mode === 'text' ? (
          <div>
            <label className="label" htmlFor="phone">Phone number</label>
            <input id="phone" type="tel" inputMode="tel" autoComplete="tel" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(612) 555-0142" />
          </div>
        ) : (
        <div>
          <label className="label" htmlFor="email">{mode === 'login' && !noPhone ? 'Email or phone number' : 'Email'}</label>
          <input id="email" type={mode === 'login' && !noPhone ? 'text' : 'email'} inputMode={mode === 'login' ? 'email' : undefined} autoCapitalize="none" autoComplete={mode === 'login' ? 'username' : 'email'} className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={mode === 'login' && !noPhone ? 'name@email.com or (612) 555-0142' : 'name@email.com'} />
        </div>
        )}
        {!['reset', 'link', 'text'].includes(mode) && (
          <div>
            <label className="label" htmlFor="pw">Password</label>
            <input id="pw" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} className="input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
          </div>
        )}
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        <button className="btn-orange w-full" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'login' ? 'Log in' : mode === 'link' ? 'Email me a sign-in link' : mode === 'text' ? 'Text me a sign-in link' : 'Send reset link'}
        </button>
      </form>
      {mode === 'login' && (
        <button type="button" className="btn-outline mt-3 w-full" onClick={() => { setMode('link'); setMsg(null) }}>No password? Email me a sign-in link</button>
      )}
      {mode === 'login' && !noPhone && (
        <button type="button" className="btn-outline mt-2 w-full" onClick={() => { setMode('text'); setMsg(null) }}>Signed up with a phone? Text me a sign-in link</button>
      )}
      {simple && mode === 'signup' && (
        <button type="button" className="mt-4 block text-base font-bold underline" onClick={() => { setMode('login'); setMsg(null) }}>Already a Host? Log in</button>
      )}
      {simple && mode === 'login' && (
        <button type="button" className="mt-4 block text-base font-bold underline" onClick={() => { setMode('signup'); setMsg(null) }}>New here? Sign up</button>
      )}
      {!(simple && mode === 'signup') && (
        <button type="button" className="mt-3 block text-sm font-bold underline" onClick={() => { setMode(['reset', 'link', 'text'].includes(mode) ? 'login' : 'reset'); setMsg(null) }}>
          {['reset', 'link', 'text'].includes(mode) ? 'Back to log in' : 'Forgot your password?'}
        </button>
      )}
    </div>
  )
}
