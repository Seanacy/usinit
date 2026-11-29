import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Notice } from './Layout'

export default function AuthBox({ title = 'Log in or sign up', intro, redirectPath, allowSignup = true, role, startMode }) {
  const [mode, setMode] = useState(startMode || (allowSignup ? 'signup' : 'login'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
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

  async function submit(e) {
    e.preventDefault()
    setMsg(null)
    if (!email.includes('@')) return setMsg({ kind: 'error', text: 'Enter a real email address.' })
    if (mode !== 'reset' && mode !== 'link' && password.length < 8) return setMsg({ kind: 'error', text: 'Password needs at least 8 characters.' })
    setBusy(true)
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirect, data: role ? { role } : undefined } })
        if (error) throw error
        if (!data.session) setMsg({ kind: 'ok', text: 'Almost done! Check your email (look in Spam too) and tap the link to confirm. It will bring you right back here, logged in.' })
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
      <h1 className="h2 mb-1">{mode === 'reset' ? 'Reset your password' : mode === 'link' ? 'Sign in with your email' : title}</h1>
      {intro && mode !== 'reset' && mode !== 'link' && <p className="muted mb-4">{intro}</p>}
      {mode === 'link' && <p className="muted mb-4">No password needed. We'll email you a link that signs you in.</p>}
      {allowSignup && mode !== 'reset' && mode !== 'link' && (
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setMode('signup')} className={mode === 'signup' ? 'btn-black' : 'btn-outline'}>Sign up</button>
          <button type="button" onClick={() => setMode('login')} className={mode === 'login' ? 'btn-black' : 'btn-outline'}>Log in</button>
        </div>
      )}
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@email.com" />
        </div>
        {mode !== 'reset' && mode !== 'link' && (
          <div>
            <label className="label" htmlFor="pw">Password</label>
            <input id="pw" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} className="input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
          </div>
        )}
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        <button className="btn-orange w-full" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'login' ? 'Log in' : mode === 'link' ? 'Email me a sign-in link' : 'Send reset link'}
        </button>
      </form>
      {mode === 'login' && (
        <button type="button" className="btn-outline mt-3 w-full" onClick={() => { setMode('link'); setMsg(null) }}>No password? Email me a sign-in link</button>
      )}
      <button type="button" className="mt-3 block text-sm font-bold underline" onClick={() => { setMode(mode === 'reset' || mode === 'link' ? 'login' : 'reset'); setMsg(null) }}>
        {mode === 'reset' || mode === 'link' ? 'Back to log in' : 'Forgot your password?'}
      </button>
    </div>
  )
}
