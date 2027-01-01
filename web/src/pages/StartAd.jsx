import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SUPABASE_URL, KEY, supabase } from '../lib/supabase'
import { Notice, Spinner } from '../components/Layout'
import MapPicker, { AddressSearch, FT_PER_M } from '../components/MapPicker'
import { MessageCard, MessageFields, blankMessage, checkMessage, messageRow } from '../components/SponsorMessage'

// Pay first (only for people who are NOT signed in): /ad, /start-ad, /ad?t=TOKEN, or /advertise while logged out.
// Order: 1 ad → 2 where it shows → 3 how much + PAY (Stripe) → /ad/done: sign up or sign in, which attaches the paid ad.
const FN = `${SUPABASE_URL}/functions/v1/starter-ad`
const call = async (body) => {
  const r = await fetch(FN, { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, Authorization: `Bearer ${KEY}` }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j.error) throw Object.assign(new Error(j.error || 'Something went wrong. Try again.'), { taken: j.taken })
  return j
}
const SIZES = [[150, '150 ft (a block corner)'], [400, '400 ft (about a block)'], [1320, '¼ mile'], [2640, '½ mile'], [5280, '1 mile']]
const AMOUNTS = [1000, 2000]
const STORE = 'usinit_start_ad'
const blank = { kind: 'ad', msg: { ...blankMessage }, business_name: '', headline: '', body: '', image_url: '', button_text: '', button_url: '', zone: null, size_ft: 1320, amount: 2000 }
const load = () => { try { return JSON.parse(localStorage.getItem(STORE) || 'null') } catch { return null } }
const save = (v) => { try { localStorage.setItem(STORE, JSON.stringify(v)) } catch { /* private mode */ } }

function Preview({ f }) {
  if (f.kind === 'message') return (
    <div className="mx-auto max-w-sm rounded-2xl bg-ink p-5">
      <p className="mb-3 text-center text-xs font-bold text-neutral-400">What people see when they scan a holder's code</p>
      <MessageCard preview text={f.msg.message} signedBy={f.msg.signed_by} mode={f.msg.link_mode} linkText={f.msg.link_text} url={f.msg.link_url} />
      <p className="mt-3 text-center text-sm font-bold text-orange">Each scan pays the holder 40¢</p>
    </div>
  )
  return (
    <div className="mx-auto max-w-sm rounded-2xl bg-ink p-5">
      <p className="mb-3 text-center text-xs font-bold text-neutral-400">What people see when they scan a holder's code</p>
      <div className="overflow-hidden rounded-2xl bg-white text-ink">
        <div className="bg-ink px-4 py-1 text-xs font-bold tracking-wide text-orange">FROM {(f.business_name || 'YOUR NAME').toUpperCase()}</div>
        {f.image_url ? <img src={f.image_url} alt="" className="max-h-56 w-full object-cover object-[50%_25%]" /> : <div className="flex h-32 items-center justify-center bg-neutral-100 text-sm text-neutral-500">Your picture</div>}
        <div className="p-4">
          <p className="text-xl font-extrabold leading-snug">{f.headline || 'Your headline'}</p>
          {f.body && <p className="mt-1 text-sm">{f.body}</p>}
          {f.button_text && <div className="mt-3 rounded-xl bg-orange py-2 text-center font-extrabold">{f.button_text}</div>}
        </div>
      </div>
      <p className="mt-3 text-center text-sm font-bold text-orange">Each scan pays the holder 40¢</p>
    </div>
  )
}

async function shrink(file) {
  const url = URL.createObjectURL(file)
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
  const s = Math.min(1, 1600 / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  URL.revokeObjectURL(url)
  return c.toDataURL('image/jpeg', 0.85)
}

export default function StartAd({ fromAdvertise = false }) {
  const [params] = useSearchParams()
  const token = params.get('t')
  const [f, setF] = useState(null)
  const [invite, setInvite] = useState(null)
  const [step, setStep] = useState(1)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [agree, setAgree] = useState(false)

  useEffect(() => {
    (async () => {
      const saved = load()
      if (token) {
        const { data } = await supabase.rpc('get_ad_invite', { p_token: token })
        if (data?.draft) {
          setInvite(data)
          const d = data.draft
          const mine = saved && saved.token === token ? saved : null
          setF(mine || { ...blank, ...d, token, zone: d.zone || null, size_ft: d.zone?.radius_m ? Math.round(d.zone.radius_m * FT_PER_M) : blank.size_ft })
          return
        }
      }
      const k = params.get('kind')
      const want = k === 'message' || k === 'ad' ? { kind: k } : {}
      const start = fromAdvertise ? { ...blank, kind: 'message' } : blank
      // An empty saved draft should not keep an old default pick
      const touched = saved && (saved.business_name || saved.headline || saved.body || saved.image_url || saved.zone)
      const keep = saved && !saved.token ? (touched ? saved : { ...saved, kind: start.kind }) : null
      setF(keep ? { ...start, ...keep, ...want, msg: { ...blankMessage, ...(keep.msg || {}) } } : { ...start, ...want })
    })()
  }, [token])
  useEffect(() => { if (f) save(f) }, [f])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  if (!f) return <Spinner />

  async function pickImage(e) {
    const file = e.target.files?.[0]; if (!file) return
    setErr(null); setBusy(true)
    try { const { url } = await call({ action: 'image', dataUrl: await shrink(file) }); setF({ ...f, image_url: url }) } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  function next1() {
    setErr(null)
    if (!f.business_name.trim()) return setErr(f.kind === 'message' ? 'Add your name, group or business.' : 'Add your business or band name.')
    if (f.kind === 'message') { const m = checkMessage(f.msg); if (m) return setErr(m); setStep(2); window.scrollTo({ top: 0 }); return }
    if (!f.headline.trim()) return setErr('Add a headline.')
    if (f.button_url && !/^https?:\/\//i.test(f.button_url.trim())) return setErr('The button link must start with https://')
    setStep(2); window.scrollTo({ top: 0 })
  }
  function next2() { setErr(null); if (!f.zone) return setErr('Find your spot or tap the map.'); setStep(3); window.scrollTo({ top: 0 }) }
  async function pay() {
    setErr(null)
    if (!(f.amount >= 1000)) return setErr('The smallest amount is $10.')
    if (!agree) return setErr('Check the box to agree to the advertiser terms.')
    setBusy(true)
    try {
      const r = await call({
        action: 'checkout', token: f.token || null, business_name: f.business_name, amount_cents: f.amount,
        ad: f.kind === 'message' ? { ad_type: 'message', ...messageRow(f.msg) } : { headline: f.headline, body: f.body, image_url: f.image_url, button_text: f.button_text, button_url: f.button_url },
        zone: { name: f.zone.name || f.business_name, lat: f.zone.lat, lng: f.zone.lng, radius_m: Math.round(f.size_ft / FT_PER_M) },
      })
      window.location.href = r.checkout_url
    } catch (x) { setErr(x.message); setBusy(false) }
  }

  const steps = [f.kind === 'message' ? 'Your message' : 'Your ad', 'Where it shows', 'Pay']
  const setMsg = (msg) => setF({ ...f, msg })
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-5 flex gap-1">
        {steps.map((s, i) => <div key={s} className={`h-2 flex-1 rounded-full ${i < step ? 'bg-orange' : 'bg-neutral-200 dark:bg-neutral-700'}`} />)}
      </div>
      <p className="muted text-sm font-bold">Step {step} of 3 · {steps[step - 1]}</p>

      {step === 1 && (
        <div className="mt-2 space-y-4">
          <h1 className="h1">{invite ? `We made this ad for ${invite.group_name}` : fromAdvertise ? 'Spread a little love' : 'Make your ad'}</h1>
          {fromAdvertise && !invite && (<>
            <p className="text-lg font-bold">Sponsor a kind message in your name. Every scan helps an unsheltered person earn.</p>
            <p className="muted">Opportunity Ads: your ad meets a person, not a feed. Low cost local advertising for Minneapolis and Twin Cities businesses.</p>
          </>)}
          {invite && <Notice>Everything here is just a starting point. Tap any box to change it. Nothing goes live until you pay and we approve it.</Notice>}
          {!invite && (
            <div>
              <p className="label">What do you want to show?</p>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {[['ad', 'An ad', 'Your business, band or event'], ['message', 'A kind message', 'A positive note, signed by you']].map(([k, l, d]) => (
                  <button type="button" key={k} onClick={() => setF({ ...f, kind: k })} className={`rounded-2xl border-2 p-3 text-left ${f.kind === k ? 'border-orange bg-orange/10' : 'border-neutral-300 dark:border-neutral-600'}`}>
                    <p className="font-extrabold">{l}</p><p className="text-sm">{d}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
          <Preview f={f} />
          {f.kind === 'message' ? (
            <div className="card space-y-4">
              <label className="block"><span className="label">Your name, group or business</span><input className="input" maxLength={80} value={f.business_name} onChange={set('business_name')} placeholder="Grace Lutheran Church" /><span className="muted text-xs">This is for your account. People only see the name you sign with below.</span></label>
              <MessageFields m={f.msg} setM={setMsg} />
            </div>
          ) : (
          <div className="card space-y-3">
            <label className="block"><span className="label">Business or band name</span><input className="input" maxLength={80} value={f.business_name} onChange={set('business_name')} /></label>
            <label className="block"><span className="label">Headline ({f.headline.length}/60)</span><input className="input" maxLength={60} value={f.headline} onChange={set('headline')} placeholder="Live at Day Block, Thu Dec 17" /></label>
            <label className="block"><span className="label">Details ({f.body.length}/150)</span><textarea className="input" rows={2} maxLength={150} value={f.body} onChange={set('body')} placeholder="Date, time, address, price" /></label>
            <div>
              <span className="label">Picture</span>
              <label className="btn-outline mt-1 inline-block cursor-pointer py-2">{busy ? 'Uploading…' : f.image_url ? 'Change picture' : 'Add a picture'}<input type="file" accept="image/*" className="hidden" onChange={pickImage} /></label>
              {f.image_url && <button type="button" className="ml-3 text-sm underline" onClick={() => setF({ ...f, image_url: '' })}>Remove</button>}
            </div>
            <label className="block"><span className="label">Button words (optional)</span><input className="input" maxLength={30} value={f.button_text} onChange={set('button_text')} placeholder="Get tickets" /></label>
            <label className="block"><span className="label">Button link (optional)</span><input className="input" value={f.button_url} onChange={set('button_url')} placeholder="https://" /></label>
          </div>
          )}
          {err && <Notice kind="error">{err}</Notice>}
          <button className="btn-orange w-full py-4 text-lg" onClick={next1}>Next: where it shows</button>
        </div>
      )}

      {step === 2 && (
        <div className="mt-2 space-y-4">
          <h1 className="h1">Where should your ad show?</h1>
          <p>Your ad shows to people who scan a holder's code inside this circle. {f.zone ? 'Move it or change the size any time.' : ''}</p>
          <div className="card space-y-3">
            <AddressSearch label="Find a spot, like your venue" onPick={(p) => setF({ ...f, zone: { lat: p.lat, lng: p.lng, name: p.label?.split(',').slice(0, 2).join(',').trim() || f.zone?.name } })} />
            <MapPicker point={f.zone} radius={f.size_ft / FT_PER_M} onPick={(p) => setF({ ...f, zone: { ...(f.zone || {}), lat: p.lat, lng: p.lng } })} height={340} />
            {f.zone?.name && <p className="text-sm font-bold">Center: {f.zone.name}</p>}
            <label className="block"><span className="label">How far around it</span>
              <select className="input" value={f.size_ft} onChange={(e) => setF({ ...f, size_ft: Number(e.target.value) })}>
                {SIZES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                {!SIZES.some(([v]) => v === f.size_ft) && <option value={f.size_ft}>{f.size_ft} ft</option>}
              </select>
            </label>
          </div>
          {err && <Notice kind="error">{err}</Notice>}
          <div className="flex gap-2"><button className="btn-outline flex-1 py-4" onClick={() => setStep(1)}>Back</button><button className="btn-orange flex-[2] py-4 text-lg" onClick={next2}>Next: how much</button></div>
        </div>
      )}

      {step === 3 && (
        <div className="mt-2 space-y-4">
          <h1 className="h1">How much to start?</h1>
          <p>You only pay for real scans. Each scan is 50¢, and 40¢ of it goes to the person holding the code. Start with $10 to $20. That's 20 to 40 people seeing your ad.</p>
          <div className="grid grid-cols-2 gap-3">
            {AMOUNTS.map((a) => (
              <button key={a} onClick={() => setF({ ...f, amount: a })} className={`rounded-2xl border-2 p-5 text-left ${f.amount === a ? 'border-orange bg-orange/10' : 'border-neutral-300 dark:border-neutral-600'}`}>
                <p className="text-3xl font-black">${a / 100}</p><p className="text-sm">{a / 50} scans</p>
              </button>
            ))}
          </div>
          <label className="block"><span className="label">Or type an amount ($10 or more)</span><input className="input w-40" inputMode="decimal" value={f.amount / 100} onChange={(e) => setF({ ...f, amount: Math.round(Number(e.target.value || 0) * 100) })} /></label>
          <p className="muted text-xs">A small card fee is added at checkout. Unused money stays in your balance for your next ad.</p>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>I agree to the <Link to="/advertiser-agreement" target="_blank" className="underline">advertiser terms</Link>.</span></label>
          {err && <Notice kind="error">{err}</Notice>}
          <div className="flex gap-2"><button className="btn-outline flex-1 py-4" onClick={() => setStep(2)}>Back</button>
            <button className="btn-orange flex-[2] py-4 text-lg" disabled={busy} onClick={pay}>{busy ? 'One moment…' : `Pay $${((f.amount || 0) / 100).toFixed(2)}`}</button></div>
        </div>
      )}
    </div>
  )
}

// After Stripe: /ad/done?resume=KEY. Payment is in. Now sign up or sign in to attach the ad.
export function StartAdDone() {
  const [params] = useSearchParams()
  const key = params.get('resume')
  const [s, setS] = useState(null)
  const [tries, setTries] = useState(0)
  const [mode, setMode] = useState('new')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [finished, setFinished] = useState(null)
  const [session, setSession] = useState(undefined)

  useEffect(() => { supabase.auth.getSession().then(({ data }) => setSession(data.session)) }, [])
  useEffect(() => {
    try { localStorage.removeItem(STORE) } catch { /* ignore */ }
    if (!key) return
    call({ action: 'status', resume_key: key }).then((r) => {
      setS(r); if (r.email && !email) setEmail(r.email)
      if (!r.paid && tries < 15) setTimeout(() => setTries(tries + 1), 2000)
    }).catch((e) => setErr(e.message))
  }, [key, tries])

  if (!key) return <div className="mx-auto max-w-md px-4 py-8"><Notice kind="error">This link is missing something. Check your email for the "Finish my ad" link.</Notice></div>
  if (!s) return err ? <div className="mx-auto max-w-md px-4 py-8"><Notice kind="error">{err}</Notice></div> : <Spinner />
  if (finished === 'new') return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10 text-center">
      <p className="text-5xl">🎉</p>
      <h1 className="h1">You're in, {s.business_name}!</h1>
      <p>Your ad goes to a quick review, then starts showing in your zone.</p>
      <div className="card text-left"><p className="font-extrabold">Check your email</p><p className="mt-1">We sent a link to <b>{email}</b>. Tap <b>Confirm my email</b> to log in and see your ad and scans.</p><p className="muted mt-2 text-sm">Don't see it? Check spam. It comes from team@usinit.com.</p></div>
    </div>
  )
  if (finished === 'existing' || s.claimed) return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10 text-center">
      <p className="text-5xl">🎉</p>
      <h1 className="h1">Your ad is set up</h1>
      <p>It goes to a quick review, then starts showing in your zone.</p>
      <Link to="/advertise" className="btn-orange inline-block px-6 py-4 text-lg">See my ad</Link>
    </div>
  )
  if (!s.paid) return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10 text-center">
      <Spinner />
      <p>Checking your payment…</p>
      {tries >= 15 && <Notice>This is taking longer than normal. We'll email you a "Finish my ad" link as soon as it comes through.</Notice>}
    </div>
  )

  async function claimNew(e) {
    e.preventDefault(); setErr(null)
    if (pw.length < 8) return setErr('Your password needs at least 8 characters.')
    if (pw !== pw2) return setErr("The two passwords don't match.")
    setBusy(true)
    try { await call({ action: 'claim_new', resume_key: key, email, password: pw }); setFinished('new') }
    catch (x) { setErr(x.message); if (x.taken) setMode('existing') }
    setBusy(false)
  }
  async function claimExisting(e) {
    e?.preventDefault(); setErr(null); setBusy(true)
    try {
      let tok = session?.access_token
      if (!tok) {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: pw })
        if (error) throw new Error("That email and password don't match. Try again.")
        tok = data.session.access_token
      }
      const r = await fetch(FN, { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, Authorization: `Bearer ${tok}` }, body: JSON.stringify({ action: 'claim_existing', resume_key: key }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || j.error) throw new Error(j.error || 'Something went wrong. Try again.')
      setFinished('existing')
    } catch (x) { setErr(x.message) }
    setBusy(false)
  }

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-8">
      <p className="text-5xl text-center">✅</p>
      <h1 className="h1 text-center">Payment received</h1>
      <p className="text-center">Thank you, {s.business_name}! ${((s.amount_cents || 0) / 100).toFixed(2)} is waiting on your ad. Last step: make your account or sign in so your ad can start.</p>
      {session ? (
        <div className="card space-y-3">
          <p>You're signed in as <b>{session.user.email}</b>.</p>
          {err && <Notice kind="error">{err}</Notice>}
          <button className="btn-orange w-full py-4 text-lg" disabled={busy} onClick={claimExisting}>{busy ? 'One moment…' : 'Add this ad to my account'}</button>
        </div>
      ) : (<>
        <div className="grid grid-cols-2 gap-2">
          <button className={`rounded-xl border-2 py-3 font-bold ${mode === 'new' ? 'border-orange bg-orange/10' : 'border-neutral-300'}`} onClick={() => { setMode('new'); setErr(null) }}>I'm new</button>
          <button className={`rounded-xl border-2 py-3 font-bold ${mode === 'existing' ? 'border-orange bg-orange/10' : 'border-neutral-300'}`} onClick={() => { setMode('existing'); setErr(null) }}>I have an account</button>
        </div>
        <form className="card space-y-3" onSubmit={mode === 'new' ? claimNew : claimExisting}>
          <label className="block"><span className="label">Email</span><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="block"><span className="label">{mode === 'new' ? 'Make a password (8 or more characters)' : 'Password'}</span><input className="input" type="password" autoComplete={mode === 'new' ? 'new-password' : 'current-password'} required value={pw} onChange={(e) => setPw(e.target.value)} /></label>
          {mode === 'new' && <label className="block"><span className="label">Type the password again</span><input className="input" type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>}
          {err && <Notice kind="error">{err}</Notice>}
          <button className="btn-orange w-full py-4 text-lg" disabled={busy}>{busy ? 'One moment…' : mode === 'new' ? 'Make my account' : 'Sign in'}</button>
        </form>
        <p className="muted text-center text-xs">Closed this page? No problem. We emailed you a "Finish my ad" link.</p>
      </>)}
    </div>
  )
}
