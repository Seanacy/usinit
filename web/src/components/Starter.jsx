import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase, useSession, SITE_URL, SUPABASE_URL, KEY as ANON_KEY } from '../lib/supabase'
import { Honeypot, friendlyAuthError, useBotCheck } from '../lib/botcheck'
import { Notice, Spinner } from './Layout'
import Printables from './Printables'
import StripePayouts from './StripePayouts'

// Starter accounts: QR codes printed ahead of time. The first person to scan one claims it
// with their name + a verified email. Phone and payout info are optional.

const KEY = 'usinit_starter_claim'

export function ClaimPage() {
  const { code } = useParams()
  const nav = useNavigate()
  const session = useSession()
  const [s, setS] = useState(null)
  const [f, setF] = useState({ name: '', email: '', pw: '', pw2: '', phone: '', pay: '', handle: '', agree: false })
  const [err, setErr] = useState(null)
  const [note, setNote] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [done, setDone] = useState(null)
  const [phoneDone, setPhoneDone] = useState(null)
  const [lost, setLost] = useState({ open: false, contact: '', pin: '', busy: false, err: null, done: null })
  const [isAdmin, setIsAdmin] = useState(false)
  const bot = useBotCheck()
  useEffect(() => { if (session) supabase.rpc('is_admin').then(({ data }) => setIsAdmin(data === true)); else setIsAdmin(false) }, [session])
  async function replaceLost(e) {
    e.preventDefault()
    setLost((l) => ({ ...l, busy: true, err: null }))
    const { data, error } = await supabase.rpc('replace_lost_sign', { p_code: code, p_contact: lost.contact, p_pin: isAdmin ? null : lost.pin })
    if (error || !data?.ok) return setLost((l) => ({ ...l, busy: false, err: data?.error || error?.message || 'Something went wrong.' }))
    setLost((l) => ({ ...l, busy: false, done: data }))
  }
  const load = () => supabase.rpc('get_starter', { p_code: code }).then(({ data }) => setS(data || { status: 'none' }))
  useEffect(() => { load() }, [code]) // eslint-disable-line react-hooks/exhaustive-deps

  // After the email link logs them in, finish the claim.
  useEffect(() => {
    if (!session || !s || !['reserved', 'claimed'].includes(s.status) || done) return
    supabase.rpc('finish_starter_claim', { p_code: code }).then(({ data, error }) => {
      if (error) { if (s.status === 'claimed') nav(`/s/${code}`, { replace: true }); else if (['Log in first.', 'Tap the link in your email first.'].includes(error.message)) setNote(true); else if (/different email|already has a holder account/i.test(error.message)) { /* someone else (like the admin) is logged in on this phone: just wait for the holder's email link */ } else setErr(error.message) }
      else { setDone(data); setPwDone(!!session.user?.user_metadata?.pw_set); try { localStorage.removeItem(KEY) } catch { /* off */ } }
    })
  }, [session, s]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (s?.status === 'none' || (s?.status === 'claimed' && !done && session === null)) nav(`/s/${code}`, { replace: true }) }, [s, session]) // eslint-disable-line react-hooks/exhaustive-deps
  const [pwDone, setPwDone] = useState(false)
  const [pw, setPw] = useState({ a: '', b: '' })
  async function savePw(e) {
    e.preventDefault(); setErr(null)
    if (pw.a.length < 8) return setErr('Your password needs at least 8 characters.')
    if (pw.a !== pw.b) return setErr('The two passwords don’t match. Type them again.')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw.a, data: { pw_set: true } })
    setBusy(false)
    if (error) return setErr(error.message)
    setPwDone(true); window.scrollTo({ top: 0 })
  }

  const [wait, setWait] = useState(0)
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t) }, [wait])
  // New claims: make the account with the password they picked; the email link then finishes the claim.
  // If the email already has an account, fall back to a one-time sign-in link (their old password stays).
  async function signUpWithPassword(email, password) {
    const bc = await bot.ready()
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/claim/${code}`, data: { pw_set: true, bc } } })
    if (error) {
      if (/database error saving new user/i.test(error.message || '')) throw friendlyAuthError(error)
      const m = /after (\d+) seconds?/.exec(error.message || '')
      if (m) { setWait(Number(m[1])); throw new Error('We just sent you an email. Check your inbox (and your Spam folder) first.') }
      if (/already registered|already exists/i.test(error.message || '')) return sendLink(email)
      throw error
    }
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return sendLink(email)
    setWait(60)
  }

  async function sendLink(email) {
    const bc = await bot.ready()
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/claim/${code}`, shouldCreateUser: true, data: { bc } } })
    if (error) {
      if (/database error saving new user/i.test(error.message || '')) throw friendlyAuthError(error)
      const m = /after (\d+) seconds?/.exec(error.message || '')
      if (m) { setWait(Number(m[1])); throw new Error('We just sent you an email. Check your inbox (and your Spam folder) first.') }
      throw error
    }
    setWait(60)
  }

  async function claim(e) {
    e.preventDefault()
    setErr(null)
    if (f.pw.length < 8) return setErr('Your password needs at least 8 characters.')
    if (f.pw !== f.pw2) return setErr('The two passwords don’t match. Type them again.')
    const email = f.email.trim().toLowerCase()
    const phoneDigits = f.phone.replace(/[^0-9]/g, '')
    if (!email && phoneDigits.length < 10) return setErr('Type an email or a phone number. You need one of them to get back in later.')
    setBusy(true)
    // Bots fill the hidden box: show nothing useful and send nothing.
    if (bot.isBot()) { await bot.ready(); setBusy(false); return setErr('Something went wrong. Try again.') }
    if (!email) {
      // Phone only: the account is made on the spot and this phone is logged in right away.
      try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/starter-phone-claim`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON_KEY },
          body: JSON.stringify({ code, name: f.name, phone: f.phone, password: f.pw, pay: f.pay || null, handle: f.handle, agree: f.agree, bc: await bot.ready() }),
        })
        const out = await res.json().catch(() => ({}))
        if (!res.ok || !out.ok) throw new Error(out.error || 'Something went wrong. Try again.')
        try { localStorage.removeItem(KEY) } catch { /* off */ }
        setBusy(false); setPhoneDone(out.code); return
      } catch (e2) { setErr(e2.message); setBusy(false); return }
    }
    const { error } = await supabase.rpc('reserve_starter', {
      p_code: code, p_name: f.name, p_email: email, p_phone: f.phone || null,
      p_pay_method: f.pay || null, p_pay_handle: f.pay ? f.handle : null, p_agree: f.agree,
    })
    if (error) { setErr(error.message); setBusy(false); return }
    try { await signUpWithPassword(email, f.pw); localStorage.setItem(KEY, JSON.stringify({ code, email })) } catch (e2) { setErr(e2.message); setBusy(false); return }
    setBusy(false); setSent(email); load()
  }

  async function resend() {
    setErr(null)
    let email = sent
    try { const m = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!email && m?.code === code) email = m.email } catch { /* off */ }
    if (!email) return setErr('Type your email in the box again to get a new link.')
    try { await sendLink(email); setSent(email) } catch (e2) { setErr(e2.message) }
  }

  if (!s || session === undefined) return <Spinner />

  if (lost.done) return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10 text-center">
      <p className="text-5xl">✅</p>
      <h1 className="h1">Sign replaced!</h1>
      <p className="text-lg">{lost.done.name || 'The holder'}'s account is now on this sign, <b>#{lost.done.new_code}</b>.</p>
      <p>Their old sign{lost.done.old_code ? <> <b>#{lost.done.old_code}</b></> : ''} no longer works. Their money, password and log-in stay the same.</p>
    </div>
  )

  if (phoneDone) return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10 text-center">
      <p className="text-5xl">🎉</p>
      <h1 className="h1">This code is yours!</h1>
      <p className="text-lg">You are holder <b>#{phoneDone}</b>. Every scan of your sign counts for you.</p>
      <p>To log in later, go to the log-in page and type this <b>phone number</b> and your <b>password</b>. Forgot the password? Tap <b>"Text me a sign-in link"</b>.</p>
      <Link to="/login" className="btn-orange block w-full py-4 text-lg">Log in</Link>
      <Link to="/earn" className="block font-bold underline">💰 Want to earn more? Bring people in.</Link>
    </div>
  )

  if (done && !pwDone) return (
    <form onSubmit={savePw} className="mx-auto max-w-md space-y-4 px-4 py-10">
      <p className="text-center text-5xl">🎉</p>
      <h1 className="h1 text-center">This code is yours!</h1>
      <p className="text-center text-lg">You are holder <b>#{done.code}</b>. Every scan of your sign pays you.</p>
      <div className="card space-y-3">
        <p className="text-xl font-extrabold">Last step: make a password</p>
        <p>You need it to log back in and see your money.</p>
        <label className="block"><span className="label">Password (8 or more letters or numbers)</span>
          <input className="input text-lg" type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} /></label>
        <label className="block"><span className="label">Type it again</span>
          <input className="input text-lg" type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} /></label>
        {err && <Notice kind="error">{err}</Notice>}
        <button type="submit" className="btn-orange w-full py-4 text-lg" disabled={busy}>{busy ? 'Saving…' : 'Save my password'}</button>
      </div>
    </form>
  )

  if (done) return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10">
      <p className="text-center text-lg font-bold">✅ Password saved. You’re all set, holder #{done.code}.</p>
      <p className="font-bold">Optional: have an ID and a debit card or bank account? Set up direct pay now. No ID? Skip this. Cash App or Venmo works.</p>
      <StripePayouts kind="holder" title="Get paid to a debit card or bank" />
      <Link to="/holder" className="btn-black block w-full py-4 text-center text-lg">Skip for now. Go to my account</Link>
      <Link to="/earn" className="block text-center font-bold underline">💰 Want to earn more? Bring people in.</Link>
    </div>
  )

  if (s.status === 'reserved') return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10">
      <h1 className="h1">📧 Check your email</h1>
      <p className="text-lg">We sent a link to <b>{sent || s.email_hint}</b>.</p>
      <ol className="list-decimal space-y-1 pl-5 text-lg">
        <li>Open your email on this phone.</li>
        <li>Find the email from Us In It.</li>
        <li>Tap the link inside it.</li>
      </ol>
      <p>Then this code is yours. Nobody else can claim it while you finish.</p>
      {note && <Notice kind="note">📧 Please check your email and tap the link to verify. Then you can finish here.</Notice>}
      {err && <Notice kind="error">{err}</Notice>}
      <button type="button" className="btn-outline w-full py-3" onClick={resend} disabled={wait > 0}>{wait > 0 ? `Send again in ${wait} seconds` : 'Send the email again'}</button>
      <p className="muted text-sm">Not your email? Ask the person who gave you this sheet.</p>
    </div>
  )

  return (
    <form onSubmit={claim} className="mx-auto max-w-md space-y-4 px-4 py-8">
      <Honeypot {...bot.field} />
      <h1 className="h1">Claim this code</h1>
      <p className="text-lg">Once it’s yours, every scan of this sign pays you.</p>
      <label className="block"><span className="label">Your first name *</span>
        <input className="input text-lg" maxLength={40} autoComplete="given-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <span className="muted text-sm">Private. Only you see it, unless you choose to show it later.</span></label>
      <p className="rounded-xl bg-orange/10 p-3 text-sm font-bold">Give us an email, a phone number, or both. You need at least one to get back into your account.</p>
      <label className="block"><span className="label">Your email</span>
        <input className="input text-lg" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <span className="muted text-sm">If you give an email, we send a link there. Tap it to finish.</span></label>
      <label className="block"><span className="label">Your phone number</span>
        <input className="input text-lg" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <span className="muted text-sm">No email? Use a phone you trust. We can text you a link to log in.</span></label>
      <label className="block"><span className="label">Make a password * (8 or more letters or numbers)</span>
        <input className="input text-lg" type="password" autoComplete="new-password" value={f.pw} onChange={(e) => setF({ ...f, pw: e.target.value })} />
        <span className="muted text-sm">You use it with your email or phone number to log in and see your money.</span></label>
      <label className="block"><span className="label">Type the password again *</span>
        <input className="input text-lg" type="password" autoComplete="new-password" value={f.pw2} onChange={(e) => setF({ ...f, pw2: e.target.value })} /></label>
      <div>
        <p className="label">How do you want to get paid? (optional)</p>
        <div className="grid grid-cols-3 gap-2">
          {[['cashapp', 'Cash App'], ['venmo', 'Venmo'], ['', 'Later']].map(([k, l]) => (
            <button key={l} type="button" onClick={() => setF({ ...f, pay: k })} className={`rounded-xl border-2 py-3 font-bold ${f.pay === k ? 'border-orange bg-orange text-ink' : 'border-neutral-300 dark:border-neutral-600'}`}>{l}</button>
          ))}
        </div>
        {f.pay && <>
          <p className="mt-2 text-sm font-bold">Which {f.pay === 'cashapp' ? 'Cash App' : 'Venmo'} should we send it to?</p>
          <p className="muted text-sm">It can be yours, or someone you trust.</p>
          <input className="input mt-1 text-lg" autoCapitalize="none" placeholder={f.pay === 'cashapp' ? '$cashtag' : '@venmo-username'} value={f.handle} onChange={(e) => setF({ ...f, handle: e.target.value })} />
        </>}
        <p className="muted mt-1 text-sm">You can also set up a debit card later in your account.</p>
      </div>
      <label className="flex items-start gap-3 text-lg">
        <input type="checkbox" className="mt-1 h-6 w-6 accent-[#FF6A00]" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} />
        <span>I agree to the <a href="/holder-agreement" target="_blank" rel="noreferrer" className="font-bold underline">Holder Agreement</a>.</span>
      </label>
      {err && <Notice kind="error">{err}</Notice>}
      <button type="submit" className="btn-orange w-full py-4 text-lg" disabled={busy}>{busy ? 'Claiming…' : 'Claim this code'}</button>
      <div className="border-t border-neutral-200 pt-4 dark:border-neutral-700">
        {!lost.open ? (
          <button type="button" className="text-sm font-bold underline" onClick={() => setLost((l) => ({ ...l, open: true }))}>Replacing a lost sign? (Us In It team only)</button>
        ) : (
          <div className="space-y-3 rounded-xl border-2 border-neutral-300 p-3 dark:border-neutral-600">
            <p className="font-extrabold">Replace a lost sign</p>
            <p className="muted text-sm">Moves a holder's account to this sign. Their money and password stay the same. Their old sign stops working.</p>
            <label className="block"><span className="label">Holder's email or phone number</span>
              <input className="input text-lg" autoCapitalize="none" inputMode="email" value={lost.contact} onChange={(e) => setLost({ ...lost, contact: e.target.value })} /></label>
            {isAdmin ? <p className="text-sm font-bold">You're logged in as admin. No PIN needed.</p> : (
              <label className="block"><span className="label">Team PIN</span>
                <input className="input text-lg" type="password" inputMode="numeric" autoComplete="off" value={lost.pin} onChange={(e) => setLost({ ...lost, pin: e.target.value })} /></label>
            )}
            {lost.err && <Notice kind="error">{lost.err}</Notice>}
            <button type="button" className="btn-black w-full py-3" disabled={lost.busy} onClick={replaceLost}>{lost.busy ? 'Moving…' : 'Move their account to this sign'}</button>
          </div>
        )}
      </div>
    </form>
  )
}

// Admin: make, track, free and print starter codes.
export function AdminStarters() {
  const [list, setList] = useState(null)
  const [n, setN] = useState(1)
  const [msg, setMsg] = useState(null)
  const [printing, setPrinting] = useState(null)
  const load = () => supabase.rpc('admin_starters').then(({ data }) => setList(data || []))
  useEffect(() => { load() }, [])
  async function run(fn, args, ok) {
    setMsg(null)
    const { error } = await supabase.rpc(fn, args)
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: ok }); load()
  }
  if (printing) return (
    <div>
      <button type="button" className="no-print btn-black mb-4 w-full py-3" onClick={() => setPrinting(null)}>← Back</button>
      <Printables holder={{ holder_code: printing.code, first_name: '' }} />
    </div>
  )
  if (!list) return <Spinner />
  const count = (st) => list.filter((x) => x.status === st).length
  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <h2 className="h2">Starter accounts</h2>
        <p>Print these ahead of time. The first person to scan one claims it with their name and a verified email.</p>
        <p className="font-bold">{count('open')} ready · {count('reserved')} waiting for email · {count('claimed')} claimed</p>
        <div className="flex gap-2">
          <input className="input w-24 text-lg" type="number" min={1} max={50} value={n} onChange={(e) => setN(Number(e.target.value))} />
          <button type="button" className="btn-orange flex-1 py-3" onClick={() => run('admin_make_starters', { p_n: n }, `Made ${n}.`)}>Make {n} starter {n === 1 ? 'code' : 'codes'}</button>
        </div>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      </div>
      {list.map((x) => (
        <div key={x.code} className="card space-y-2">
          <p className="text-lg font-extrabold">Account {x.label} · #{x.code}</p>
          {x.status === 'open' && <p>✅ Ready to hand out</p>}
          {x.status === 'reserved' && <p>⏳ Waiting for {x.name} to tap the email link ({x.email})</p>}
          {x.status === 'claimed' && <p>🎉 Claimed by {x.holder_first || x.name}</p>}
          <div className="flex flex-wrap gap-2">
            {x.status !== 'claimed' && <button type="button" className="btn-black py-2" onClick={() => setPrinting(x)}>🖨️ Print sign</button>}
            {x.status === 'reserved' && <button type="button" className="btn-outline py-2" onClick={() => window.confirm(`Free Account ${x.label} so someone else can claim it?`) && run('admin_free_starter', { p_code: x.code }, 'Freed. Anyone can claim it now.')}>Free this code</button>}
            <a className="btn-outline py-2" href={`${SITE_URL}/claim/${x.code}`} target="_blank" rel="noreferrer">Open claim page</a>
          </div>
        </div>
      ))}
    </div>
  )
}
