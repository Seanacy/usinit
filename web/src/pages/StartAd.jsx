import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SUPABASE_URL, KEY, supabase } from '../lib/supabase'
import { Notice, Spinner } from '../components/Layout'
import MapPicker, { AddressSearch, FT_PER_M } from '../components/MapPicker'

// "Sign up backwards": /start-ad (blank) or /start-ad?t=TOKEN (made for them from an ad email).
// Order: 1 ad → 2 where it shows → 3 how much → 4 account → pay (Stripe) → then confirm email.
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
const blank = { business_name: '', headline: '', body: '', image_url: '', button_text: '', button_url: '', zone: null, size_ft: 1320, amount: 2000 }
const load = () => { try { return JSON.parse(localStorage.getItem(STORE) || 'null') } catch { return null } }
const save = (v) => { try { localStorage.setItem(STORE, JSON.stringify(v)) } catch { /* private mode */ } }

function Preview({ f }) {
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
  const resume = params.get('resume')
  const [f, setF] = useState(null)
  const [invite, setInvite] = useState(null)
  const [step, setStep] = useState(1)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [acct, setAcct] = useState({ email: '', password: '', confirm: '', agree: false })
  const [existing, setExisting] = useState(false)
  async function checkEmail() { try { const r = await call({ action: 'check_email', email: acct.email }); setExisting(!!r.exists) } catch { setExisting(false) } }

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
      setF(saved && !saved.token ? saved : { ...blank })
    })()
  }, [token])
  useEffect(() => { if (f) save(f) }, [f])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  if (resume) return <Resume resumeKey={resume} />
  if (!f) return <Spinner />

  async function pickImage(e) {
    const file = e.target.files?.[0]; if (!file) return
    setErr(null); setBusy(true)
    try { const { url } = await call({ action: 'image', dataUrl: await shrink(file) }); setF({ ...f, image_url: url }) } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  function next1() {
    setErr(null)
    if (!f.business_name.trim()) return setErr('Add your business or band name.')
    if (!f.headline.trim()) return setErr('Add a headline.')
    if (f.button_url && !/^https?:\/\//i.test(f.button_url.trim())) return setErr('The button link must start with https://')
    setStep(2); window.scrollTo({ top: 0 })
  }
  function next2() { setErr(null); if (!f.zone) return setErr('Find your spot or tap the map.'); setStep(3); window.scrollTo({ top: 0 }) }
  async function go(e) {
    e.preventDefault(); setErr(null)
    if (!existing && acct.password.length < 8) return setErr('Your password needs at least 8 characters.')
    if (!existing && acct.password !== acct.confirm) return setErr("The two passwords don't match.")
    if (!acct.agree) return setErr('Check the box to agree to the advertiser terms.')
    setBusy(true)
    try {
      const r = await call({
        action: 'start', token: f.token || null, business_name: f.business_name, email: acct.email, password: acct.password, amount_cents: f.amount,
        ad: { headline: f.headline, body: f.body, image_url: f.image_url, button_text: f.button_text, button_url: f.button_url },
        zone: { name: f.zone.name || f.business_name, lat: f.zone.lat, lng: f.zone.lng, radius_m: Math.round(f.size_ft / FT_PER_M) },
      })
      save({ ...f, resume_key: r.resume_key })
      window.location.href = r.checkout_url
    } catch (x) { setErr(x.message); setBusy(false) }
  }

  const steps = ['Your ad', 'Where it shows', 'How much', 'Your account']
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-5 flex gap-1">
        {steps.map((s, i) => <div key={s} className={`h-2 flex-1 rounded-full ${i < step ? 'bg-orange' : 'bg-neutral-200 dark:bg-neutral-700'}`} />)}
      </div>
      <p className="muted text-sm font-bold">Step {step} of 4 · {steps[step - 1]}</p>

      {step === 1 && (
        <div className="mt-2 space-y-4">
          <h1 className="h1">{invite ? `We made this ad for ${invite.group_name}` : fromAdvertise ? 'Advertise with Us In It' : 'Make your ad'}</h1>
          {!invite && <p>Make your ad first. Pay only for real scans by real people nearby. 40¢ of every 50¢ scan goes to the person holding the code. <Link to="/advertise?login=1" className="font-bold underline">Already have an account? Log in</Link></p>}
          {invite && <Notice>Everything here is just a starting point. Tap any box to change it. Nothing goes live until you pay and we approve it.</Notice>}
          <Preview f={f} />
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
          {err && <Notice kind="error">{err}</Notice>}
          <div className="flex gap-2"><button className="btn-outline flex-1 py-4" onClick={() => setStep(2)}>Back</button>
            <button className="btn-orange flex-[2] py-4 text-lg" onClick={() => { setErr(null); if (!(f.amount >= 1000)) return setErr('The smallest amount is $10.'); setStep(4); window.scrollTo({ top: 0 }) }}>Next: your account</button></div>
        </div>
      )}

      {step === 4 && (
        <form className="mt-2 space-y-4" onSubmit={go}>
          <h1 className="h1">Last step: your account</h1>
          <p>{existing ? 'Welcome back.' : "This is how you'll log in to see your ad and your scans."}</p>
          <div className="card space-y-3">
            <label className="block"><span className="label">Email</span><input className="input" type="email" autoComplete="email" required value={acct.email} onBlur={checkEmail} onChange={(e) => { setAcct({ ...acct, email: e.target.value }); setExisting(false) }} /></label>
            {existing ? (
              <Notice>You already have an Us In It account with this email. No password needed now. Pay below, then tap the sign in link we email you to see your ad.</Notice>
            ) : (<>
              <label className="block"><span className="label">Password (8 or more characters)</span><input className="input" type="password" autoComplete="new-password" required value={acct.password} onChange={(e) => setAcct({ ...acct, password: e.target.value })} /></label>
              <label className="block"><span className="label">Type the password again</span><input className="input" type="password" autoComplete="new-password" required value={acct.confirm} onChange={(e) => setAcct({ ...acct, confirm: e.target.value })} /></label>
            </>)}
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={acct.agree} onChange={(e) => setAcct({ ...acct, agree: e.target.checked })} /><span>I agree to the <Link to="/advertiser-agreement" target="_blank" className="underline">advertiser terms</Link>.</span></label>
          </div>
          {err && <Notice kind="error">{err} {/already has/.test(err) && <Link to="/advertise" className="font-bold underline">Log in</Link>}</Notice>}
          <div className="flex gap-2"><button type="button" className="btn-outline flex-1 py-4" onClick={() => setStep(3)}>Back</button>
            <button className="btn-orange flex-[2] py-4 text-lg" disabled={busy}>{busy ? 'One moment…' : `Pay $${(f.amount / 100).toFixed(2)} and finish`}</button></div>
          <p className="muted text-center text-xs">{existing ? "After you pay, we'll email you a link to sign in." : "After you pay, we'll email you a link to confirm your email."}</p>
        </form>
      )}
    </div>
  )
}

function Resume({ resumeKey }) {
  const [s, setS] = useState(null)
  const [amt, setAmt] = useState(2000)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { call({ action: 'status', resume_key: resumeKey }).then(setS).catch((e) => setErr(e.message)) }, [resumeKey])
  if (err && !s) return <div className="mx-auto max-w-md px-4 py-8"><Notice kind="error">{err}</Notice></div>
  if (!s) return <Spinner />
  if (s.paid) return <Done s={s} />
  async function pay() {
    setBusy(true); setErr(null)
    try { const r = await call({ action: 'pay', resume_key: resumeKey, amount_cents: amt }); window.location.href = r.checkout_url } catch (x) { setErr(x.message); setBusy(false) }
  }
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-8">
      <h1 className="h1">Your ad is ready</h1>
      <p>{s.business_name}, your ad is saved. Pick an amount to finish.</p>
      <div className="grid grid-cols-2 gap-3">
        {AMOUNTS.map((a) => <button key={a} onClick={() => setAmt(a)} className={`rounded-2xl border-2 p-4 ${amt === a ? 'border-orange bg-orange/10' : 'border-neutral-300'}`}><p className="text-2xl font-black">${a / 100}</p><p className="text-sm">{a / 50} scans</p></button>)}
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      <button className="btn-orange w-full py-4 text-lg" disabled={busy} onClick={pay}>{busy ? 'One moment…' : `Pay $${(amt / 100).toFixed(2)}`}</button>
    </div>
  )
}

function Done({ s }) {
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10 text-center">
      <p className="text-5xl">🎉</p>
      <h1 className="h1">You're in, {s.business_name}!</h1>
      <p>Your payment went through. Your ad goes to a quick review, then starts showing in your zone.</p>
      <div className="card text-left">
        <p className="font-extrabold">One last thing</p>
        <p className="mt-1">We sent an email to <b>{s.email_hint}</b>. Tap <b>{s.existing ? 'Sign in to see my ad' : 'Confirm my email'}</b> in it to log in and see your ad and scans.</p>
        <p className="muted mt-2 text-sm">Don't see it? Check your spam folder. It comes from team@usinit.com.</p>
      </div>
    </div>
  )
}

export function StartAdDone() {
  const [params] = useSearchParams()
  const key = params.get('resume')
  const [s, setS] = useState(null)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    try { localStorage.removeItem(STORE) } catch { /* ignore */ }
    if (!key) return
    call({ action: 'status', resume_key: key }).then((r) => { setS(r); if (!r.paid && tries < 10) setTimeout(() => setTries(tries + 1), 2000) }).catch(() => {})
  }, [key, tries])
  if (!s) return <Spinner />
  return <Done s={s} />
}
