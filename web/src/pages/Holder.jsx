import InstallApp from '../components/InstallApp'
import { EarnMoreCard } from './Earn'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { money, supabase, uploadPhoto, useSession, SUPABASE_URL, KEY as ANON_KEY } from '../lib/supabase'
import AuthBox from '../components/AuthBox'
import { Notice, Spinner } from '../components/Layout'
import Printables, { scanUrl, useQR } from '../components/Printables'
import { QR_STYLES } from '../lib/qrstyle'
import { HolderShares } from './Booking'
import { HolderDigital } from './Digital'
import HolderCashout from '../components/HolderCashout'
import { FIRST, QUESTIONS } from '../lib/questions'
import { PERSPECTIVES, PERSPECTIVE_DAYS } from '../lib/perspective'
import { getRef } from '../lib/ref'

function Question({ x, value, onChange }) {
  return (
    <div>
      <label className="text-sm font-bold" htmlFor={`q_${x.key}`}>{x.q}</label>
      <textarea id={`q_${x.key}`} className="input mt-1 min-h-[70px]" maxLength={300} value={value} onChange={onChange} />
    </div>
  )
}

function ProfileForm({ session, existing, onSaved }) {
  const [f, setF] = useState({
    first_name: existing?.private_name || existing?.first_name || '', story: existing?.story || '', general_area: existing?.general_area || '',
    photo_url: existing?.photo_url || '', listed_in_directory: existing?.listed_in_directory || false, allow_champions: existing?.allow_champions || false, digital_only: existing?.digital_only || false, housing_unstable: existing?.housing_unstable || false,
    answers: existing?.answers || {},
  })
  const [more, setMore] = useState(QUESTIONS.slice(FIRST).some((x) => existing?.answers?.[x.key]))
  const setA = (k) => (e) => setF({ ...f, answers: { ...f.answers, [k]: e.target.value } })
  const [agree, setAgree] = useState(!!existing)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function photo(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true); setErr(null)
    try { setF({ ...f, photo_url: await uploadPhoto(file, session.user.id) }) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }

  async function save(e) {
    e.preventDefault(); setErr(null)
    if (!f.first_name.trim()) return setErr('Add your first name.')
    if (!agree) return setErr('Please read and accept the Holder Agreement.')
    setBusy(true)
    const answers = Object.fromEntries(Object.entries(f.answers).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))
    const row = { ...f, first_name: f.first_name.trim(), answers }
    const q = existing
      ? supabase.from('holders').update(row).eq('id', existing.id)
      : supabase.from('holders').insert({ ...row, user_id: session.user.id, agreement_accepted_at: new Date().toISOString(), ref_code: getRef() || null })
    const { error } = await q
    setBusy(false)
    if (error) return setErr(error.message)
    onSaved()
  }

  return (
    <form onSubmit={save} className="card space-y-4">
      <h2 className="h2">{existing ? 'Edit your profile' : 'Tell people about you'}</h2>
      <div>
        <label className="label" htmlFor="fn">First name only</label>
        <input id="fn" className="input" maxLength={40} value={f.first_name} onChange={set('first_name')} placeholder="Marcus" />
      </div>
      <div>
        <p className="label">Photo (optional, but people give more when they can see you)</p>
        <div className="flex items-center gap-3">
          {f.photo_url && <img src={f.photo_url} alt="" className="h-16 w-16 rounded-full object-cover" />}
          <label className="btn-outline cursor-pointer">
            {f.photo_url ? 'Change photo' : 'Take or pick a photo'}
            <input type="file" accept="image/*" capture="user" className="hidden" onChange={photo} />
          </label>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="story">Your story, in your own words (optional)</label>
        <p className="muted mb-2 text-sm">People read this when they tap "Meet" after scanning your code. You can add it now or later. Ideas: What's one thing you want people to know about you? What are you working toward? What do you like to do? Share only what you're comfortable sharing.</p>
        <textarea id="story" className="input min-h-[140px]" maxLength={1000} value={f.story} onChange={set('story')} placeholder="I'm Marcus. I grew up in north Minneapolis and I'm saving for a deposit on an apartment…" />
        <p className="muted mt-1 text-right text-xs">{f.story.length} / 1000</p>
      </div>
      <div className="space-y-3">
        <div>
          <p className="label">Questions (all optional)</p>
          <p className="muted text-sm">Answer any you want, skip the rest. Your answers show on your public page. Don't share private things like health, legal issues, or where you sleep.</p>
        </div>
        {QUESTIONS.slice(0, FIRST).map((x) => <Question key={x.key} x={x} value={f.answers[x.key] || ''} onChange={setA(x.key)} />)}
        <button type="button" className="btn-outline w-full" onClick={() => setMore(!more)}>{more ? 'Hide more questions ▲' : 'More questions ▼'}</button>
        {more && QUESTIONS.slice(FIRST).map((x) => <Question key={x.key} x={x} value={f.answers[x.key] || ''} onChange={setA(x.key)} />)}
      </div>
      <div>
        <label className="label" htmlFor="area">General area (never an exact corner)</label>
        <input id="area" className="input" maxLength={80} value={f.general_area} onChange={set('general_area')} placeholder="Uptown, Downtown, Lake Street…" />
      </div>
      <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 accent-[#FF6A00]" checked={f.listed_in_directory} onChange={set('listed_in_directory')} /><span>List me in the public directory</span></label>
      <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 accent-[#FF6A00]" checked={f.housing_unstable} onChange={set('housing_unstable')} /><span>Share my scan spots with partner apps for extra earning chances <span className="muted">(optional)</span><span className="muted block text-sm">When this is on, the spot where your code gets scanned (and the hour) is shared with our partner apps TentCity, BridgeWork and OSAAT, so they can send you work and offers nearby. Your name isn't attached and the person scanning stays anonymous. Turn it off anytime, and ask us to delete your past spots whenever you want.</span></span></label>
      <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 accent-[#FF6A00]" checked={f.digital_only} onChange={set('digital_only')} /><span>I'm not on the street. I'll share my code online only (couch-surfing, in a shelter, or another hard time).</span></label>
      <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 accent-[#FF6A00]" checked={f.allow_champions} onChange={set('allow_champions')} /><span>Allow Heroes and creators to share my code (at school, at work, online)</span></label>
      {!existing && (
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-[#FF6A00]" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I read and agree to the <Link to="/holder-agreement" target="_blank" className="font-bold underline">Holder Agreement</Link>, including the walking rules.</span>
        </label>
      )}
      {existing && <p className="muted text-sm">Changes to your name, photo, story, and answers show right away. Us In It may review them.</p>}
      {err && <Notice kind="error">{err}</Notice>}
      <button className="btn-orange w-full" disabled={busy}>{busy ? 'Saving…' : existing ? 'Save changes' : 'Send for approval'}</button>
    </form>
  )
}

function Stars({ code }) {
  const [n, setN] = useState(null)
  useEffect(() => { if (code) supabase.rpc('get_public_holder', { p_code: code }).then(({ data }) => setN(data ? { s: data.stars, f: data.followers } : null)) }, [code])
  if (!n) return null
  return <p className="mt-1 text-sm font-bold">⭐ {n.s} rooting for you · {n.f} following you</p>
}

function MilestonesAndSponsors({ code }) {
  const [p, setP] = useState(null)
  const load = () => supabase.rpc('get_public_holder', { p_code: code }).then(({ data }) => setP(data))
  useEffect(() => { if (code) load() }, [code]) // eslint-disable-line
  if (!p) return null
  async function toggle(e) { await supabase.rpc('set_share_milestones', { p_on: e.target.checked }); load() }
  async function remove(sp) { if (confirm(`Remove ${sp.name} from your page?`)) { await supabase.rpc('holder_remove_sponsor', { p_adv: sp.id }); load() } }
  return (
    <div className="space-y-2 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-800">
      <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 accent-[#FF6A00]" checked={!!p.share_milestones} onChange={toggle} />
        <span>Share my milestones with followers <span className="muted block text-sm">Like "🎉 {p.first_name} just hit 100 scans!" or your first payout. Never how much money.</span></span></label>
      <div>
        <p className="font-bold">Businesses supporting you</p>
        {p.sponsors.length === 0 ? <p className="muted text-sm">None yet. Local businesses can choose to show "Supported by" on your page.</p> : p.sponsors.map((sp) => (
          <div key={sp.id} className="flex items-center justify-between gap-2 py-1"><span>{sp.name}</span><button className="text-sm font-bold underline" onClick={() => remove(sp)}>Remove</button></div>
        ))}
      </div>
    </div>
  )
}

function PostUpdates({ holder, session }) {
  const [rows, setRows] = useState(null)
  const [body, setBody] = useState('')
  const [photo, setPhoto] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const load = () => supabase.from('holder_updates').select('*').eq('holder_id', holder.id).order('created_at', { ascending: false }).limit(30).then(({ data }) => setRows(data || []))
  useEffect(() => { load() }, [holder.id]) // eslint-disable-line
  async function pick(e) {
    const file = e.target.files?.[0]; if (!file) return
    setBusy(true); setErr(null)
    try { setPhoto(await uploadPhoto(file, session.user.id)) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  async function post(e) {
    e.preventDefault(); setErr(null)
    if (!body.trim()) return setErr('Write something first.')
    setBusy(true)
    const { error } = await supabase.from('holder_updates').insert({ holder_id: holder.id, body: body.trim(), photo_url: photo || null })
    setBusy(false)
    if (error) return setErr(error.message)
    setBody(''); setPhoto(''); load()
  }
  async function del(u) { if (confirm('Delete this update?')) { await supabase.from('holder_updates').delete().eq('id', u.id); load() } }
  return (
    <div className="card space-y-3">
      <h2 className="h2">Post an update</h2>
      <p className="muted text-sm">People who follow you see your updates. Share only what you're comfortable sharing. Never post where you're staying.</p>
      <MilestonesAndSponsors code={holder.holder_code} />
      <form onSubmit={post} className="space-y-2">
        <textarea className="input min-h-[90px]" maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Got my ID today. Starting a job Monday…" />
        <div className="flex flex-wrap items-center gap-3">
          {photo && <img src={photo} alt="" className="h-14 w-14 rounded-lg object-cover" />}
          <label className="btn-outline cursor-pointer py-2">{photo ? 'Change photo' : 'Add a photo (optional)'}<input type="file" accept="image/*" className="hidden" onChange={pick} /></label>
          {photo && <button type="button" className="text-sm font-bold underline" onClick={() => setPhoto('')}>Remove photo</button>}
          <span className="muted ml-auto text-xs">{body.length} / 500</span>
        </div>
        {err && <Notice kind="error">{err}</Notice>}
        <button className="btn-orange w-full" disabled={busy}>{busy ? 'Posting…' : 'Post update'}</button>
      </form>
      {rows?.map((u) => (
        <div key={u.id} className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-700">
          <p className="muted text-xs">{u.kind === 'milestone' ? 'Milestone · ' : ''}{new Date(u.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{u.hidden ? ' · hidden by Us In It' : ''}</p>
          <p className="whitespace-pre-line">{u.body}</p>
          {u.photo_url && <img src={u.photo_url} alt="" className="mt-2 max-h-48 rounded-lg object-cover" />}
          <button className="mt-2 text-sm font-bold underline" onClick={() => del(u)}>Delete</button>
        </div>
      ))}
    </div>
  )
}

function TodayIm({ h, reload }) {
  const fresh = h.perspective && h.perspective_at && (Date.now() - new Date(h.perspective_at).getTime()) < PERSPECTIVE_DAYS * 864e5
  const [cur, setCur] = useState(fresh ? h.perspective : null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const [win, setWin] = useState('')
  const [posted, setPosted] = useState(false)
  async function pick(k) {
    setBusy(true); setErr(null); setPosted(false)
    const next = cur === k ? null : k
    const { error } = await supabase.rpc('set_perspective', { p_key: next })
    setBusy(false)
    if (error) return setErr(error.message)
    setCur(next)
  }
  async function shareWin(e) {
    e.preventDefault(); if (!win.trim()) return
    setBusy(true); setErr(null)
    const { error } = await supabase.from('holder_updates').insert({ holder_id: h.id, body: '🏆 ' + win.trim() })
    setBusy(false)
    if (error) return setErr(error.message)
    setWin(''); setPosted(true)
  }
  return (
    <div className="card space-y-3">
      <h2 className="h2">Today I'm…</h2>
      <p className="muted text-sm">Tap one. It shows on your page for {PERSPECTIVE_DAYS} days, and your followers see it. Tap it again to take it off.</p>
      <div className="flex flex-wrap gap-2">
        {PERSPECTIVES.map((x) => (
          <button key={x.key} disabled={busy} onClick={() => pick(x.key)}
            className={`rounded-full px-3 py-2 text-sm font-bold ${cur === x.key ? 'bg-orange text-ink' : 'border border-neutral-300 dark:border-neutral-600'}`}>{x.emoji} {x.label}</button>
        ))}
      </div>
      {cur === 'win' && !posted && (
        <form onSubmit={shareWin} className="space-y-2 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-800">
          <p className="text-sm font-bold">Nice! 🏆 Want to tell your followers what happened? (optional)</p>
          <textarea className="input min-h-[70px]" maxLength={480} value={win} onChange={(e) => setWin(e.target.value)} placeholder="Got my ID back today!" />
          <button className="btn-orange w-full" disabled={busy || !win.trim()}>Share my win</button>
        </form>
      )}
      {posted && <Notice kind="ok">Your win was shared with your followers.</Notice>}
      {err && <Notice kind="error">{err}</Notice>}
    </div>
  )
}

function QRStylePicker({ h, reload }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  async function pick(style) {
    setBusy(true)
    await supabase.rpc('set_my_qr_style', { p_style: style })
    setBusy(false); setOpen(false); reload()
  }
  if (!open) return <button type="button" className="btn-outline w-full" onClick={() => setOpen(true)}>{h.qr_style ? 'Change the picture in my QR code' : 'Add a picture to my QR code'}</button>
  return (
    <div className="card space-y-3">
      <p className="font-bold">Pick a picture for the middle of your QR code</p>
      <p className="muted text-sm">It shows on your code, signs, vest, and wallet card. Your code still scans the same. If you already printed signs, print new ones to show the picture.</p>
      <div className="grid grid-cols-4 gap-2">
        {QR_STYLES.map(([k, e, label]) => (
          <button key={k} type="button" disabled={busy} onClick={() => pick(k)} className={`rounded-xl border-2 p-2 text-center ${h.qr_style === k ? 'border-orange' : 'border-neutral-200 dark:border-neutral-700'}`}>
            <span className="block text-3xl">{e}</span><span className="text-xs font-bold">{label}</span>
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        {h.qr_style && <button type="button" className="btn-outline flex-1" disabled={busy} onClick={() => pick(null)}>No picture</button>}
        <button type="button" className="btn-outline flex-1" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  )
}

// Only the holder sees this box. Name and phone are never shown publicly unless they turn the name on.
function MyPrivateInfo() {
  const [p, setP] = useState(null)
  const [phone, setPhone] = useState('')
  const [editPhone, setEditPhone] = useState(false)
  const load = () => supabase.rpc('my_holder_private').then(({ data }) => { setP(data || null); setPhone(data?.phone || '') })
  useEffect(() => { load() }, [])
  if (!p) return null
  const nice = (n) => (n && n.length === 10 ? `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}` : n)
  async function savePhone() { await supabase.rpc('set_my_phone', { p_phone: phone }); setEditPhone(false); load() }
  return (
    <div className="card space-y-2">
      <h1 className="text-3xl font-extrabold">Hi, {p.name} 👋</h1>
      <p className="muted text-sm">🔒 Only you can see this box.</p>
      <p><b>Name:</b> {p.name}</p>
      {editPhone ? (
        <div className="flex gap-2">
          <input className="input flex-1" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" />
          <button type="button" className="btn-orange px-4" onClick={savePhone}>Save</button>
        </div>
      ) : (
        <p><b>Phone:</b> {p.phone ? nice(p.phone) : 'none'} <button type="button" className="text-sm font-bold underline" onClick={() => setEditPhone(true)}>{p.phone ? 'Change' : 'Add'}</button></p>
      )}
      <label className="flex items-start gap-3 pt-1">
        <input type="checkbox" className="mt-1 h-5 w-5 accent-[#FF6A00]" checked={p.show_name} onChange={async (e) => { await supabase.rpc('set_show_name', { p_on: e.target.checked }); load() }} />
        <span>Show my first name on my public page <span className="muted block text-sm">{p.show_name ? `People see “${p.name}.”` : 'People see “Holder” instead of your name.'} Your phone number is never shown.</span></span>
      </label>
    </div>
  )
}

function AddMyEmail({ session }) {
  const [email, setEmail] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  if (!String(session?.user?.email || '').endsWith('@noemail.usinit.com') || done) return null
  async function save(e) {
    e.preventDefault(); setMsg(null); setBusy(true)
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/add-email`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ email }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok || !j.ok) throw new Error(j.error || 'Something went wrong. Try again.')
      await supabase.auth.refreshSession()
      setDone(true)
    } catch (err) { setMsg(err.message) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={save} className="card space-y-2 border-2 border-orange">
      <p className="font-extrabold">Add your email</p>
      <p className="muted text-sm">You signed up with a phone number. Add an email so you can log in yourself anytime with your email and password.</p>
      <label className="sr-only" htmlFor="add-email">Your email</label>
      <input id="add-email" className="input" type="email" autoComplete="email" inputMode="email" autoCapitalize="off" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      {msg && <Notice kind="error">{msg}</Notice>}
      <button className="btn-orange w-full" disabled={busy}>{busy ? 'Saving…' : 'Add my email'}</button>
    </form>
  )
}

function BusySpotNudge() {
  const [crowded, setCrowded] = useState(false)
  useEffect(() => {
    const check = () => supabase.rpc('my_crowd_status').then(({ data }) => setCrowded(!!data?.crowded))
    check()
    const t = setInterval(check, 60000)
    return () => clearInterval(t)
  }, [])
  if (!crowded) return null
  return (
    <div className="card border-2 border-orange">
      <p className="text-lg font-extrabold">Busy spot</p>
      <p className="mt-1">Another holder is close by. Move about half a block and you'll likely get more scans.</p>
      <p className="muted mt-1 text-sm">You still get paid for every scan here.</p>
    </div>
  )
}

function Dashboard({ d, session, reload }) {
  const h = d.holder
  const [edit, setEdit] = useState(false)
  const [print, setPrint] = useState(false)
  const [big, setBig] = useState(false)
  const [copied, setCopied] = useState(false)
  const qr = useQR(h.holder_code ? scanUrl(h.holder_code) : 'https://usinit.com', h.qr_style)
  if (edit) return <ProfileForm session={session} existing={h} onSaved={() => { setEdit(false); reload() }} />
  if (print) return <div><button className="no-print mb-4 font-bold underline" onClick={() => setPrint(false)}>← Back to dashboard</button><Printables holder={h} /></div>

  if (h.status !== 'active') {
    return (
      <div className="space-y-4">
        <div className="card">
          <h2 className="h2">{h.status === 'pending' ? 'Thanks, ' + h.first_name + '! You\'re waiting for approval.' : 'Your account is turned off.'}</h2>
          <p className="muted mt-2">{h.status === 'pending' ? 'Us In It checks every new holder. Once you\'re approved, you\'ll get your 4-digit ID and QR code here.' : 'Contact Us In It for help.'}</p>
        </div>
        <button className="btn-outline w-full" onClick={() => setEdit(true)}>Edit my profile</button>
      </div>
    )
  }
  const pct = Math.min(100, Math.round((d.count_today / d.goal) * 100))
  return (
    <div className="space-y-4">
      <AddMyEmail session={session} />
      <BusySpotNudge />
      <InstallApp text="Check your money in one tap, like an app. No App Store needed." />
      <EarnMoreCard />
      <MyPrivateInfo />
      {big && qr && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-white p-6" onClick={() => setBig(false)}>
          <img src={qr} alt="Your QR code, big" className="w-full max-w-md" />
          <p className="text-5xl font-extrabold text-black">#{h.holder_code}</p>
          <button className="btn-black px-8 py-3">Close</button>
        </div>
      )}
      <div className="card space-y-3">
        <div className="flex items-center gap-4">
          {qr && <button onClick={() => setBig(true)} aria-label="Make my QR code bigger"><img src={qr} alt="Your QR code" className="h-28 w-28 rounded-lg" /></button>}
          <div>
            <p className="muted text-sm">Your holder ID</p>
            <p className="text-4xl font-extrabold">#{h.holder_code}</p>
            <Link to={`/p/${h.holder_code}`} className="text-sm font-bold underline">See my public page</Link>
            <Stars code={h.holder_code} />
          </div>
        </div>
        <p className="muted text-sm">This is your one code. Use it on your sign and online.</p>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-orange py-2" onClick={() => setBig(true)}>Make QR bigger</button>
          <button className="btn-black py-2" onClick={() => setPrint(true)}>Print my sign</button>
          <button className="btn-outline py-2" onClick={() => { navigator.clipboard?.writeText(scanUrl(h.holder_code)); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? 'Copied!' : 'Copy my link'}</button>
          {qr && <a className="btn-outline py-2 text-center" href={qr} download={`usinit-${h.holder_code}-qr.png`}>Download QR</a>}
        </div>
      </div>
      <QRStylePicker h={h} reload={reload} />
      <div className="grid grid-cols-2 gap-3">
        <div className="card"><p className="muted text-sm">Balance</p><p className="text-3xl font-extrabold">{money(d.balance_cents)}</p>
          <button className="btn-orange mt-2 w-full py-2" onClick={() => document.getElementById('cashout')?.scrollIntoView({ behavior: 'smooth' })}>Cash out</button></div>
        <div className="card"><p className="muted text-sm">Earned today</p><p className="text-3xl font-extrabold">{money(d.earned_today_cents)}</p></div>
      </div>
      <div id="cashout"><HolderCashout /></div>
      <div className="card">
        <p className="font-bold">{d.count_today} scans today · goal {d.goal}</p>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700"><div className="h-3 bg-orange" style={{ width: `${pct}%` }} /></div>
      </div>
      <TodayIm h={h} reload={reload} />
      <HolderDigital />
      <PostUpdates holder={h} session={session} />
      <HolderShares code={h.holder_code} />
      <div className="grid grid-cols-2 gap-3">
        <button className="btn-orange" onClick={() => setPrint(true)}>Print my sign</button>
        <button className="btn-outline" onClick={() => setEdit(true)}>Edit profile</button>
      </div>
      <div className="card">
        <h2 className="h2">History</h2>
        {d.ledger.length === 0 ? <p className="muted mt-2">No earnings yet. Your first scan will show up here.</p> : (
          <ul className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-700">
            {d.ledger.map((l) => (
              <li key={l.id} className="flex justify-between py-2 text-sm">
                <span>{{ scan_ad: 'Scan (business ad)', scan_fund: 'Scan (Community Fund)', tip: 'Tip', payout: 'Paid out', adjustment: 'Adjustment' }[l.kind]} · {new Date(l.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
                <span className={`font-bold ${l.amount_cents < 0 ? 'text-red-600' : ''}`}>{money(l.amount_cents)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export default function Holder() {
  const session = useSession()
  const [d, setD] = useState(undefined)
  const load = () => supabase.rpc('holder_dashboard').then(({ data }) => setD(data ?? null))
  useEffect(() => { if (session) load(); else if (session === null) setD(undefined) }, [session])

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      {/* When the page is pre-built for Google, show the signed-out view so the words can be read */}
      {session === undefined && !import.meta.env.SSR ? <Spinner /> : !session ? (
        <>
          <h1 className="h1 mb-2">Earn with Us In It</h1>
          <p className="muted mb-6">Need extra money in the Twin Cities? Carry your own QR code. Every verified scan pays you. Every holder makes their own account. You can sign up on your phone, a friend's phone, or a library or shelter computer.</p>
          <AuthBox title="Holder account" intro="Use an email you can check. You'll use it to log in and see your earnings." redirectPath="/holder" role="holder" />
        </>
      ) : d === undefined ? <Spinner /> : d === null ? (
        <>
          <h1 className="h1 mb-4">Become a holder</h1>
          <ProfileForm session={session} onSaved={load} />
        </>
      ) : (
        <Dashboard d={d} session={session} reload={load} />
      )}
    </div>
  )
}
