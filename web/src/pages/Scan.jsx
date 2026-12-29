import { LaunchGiveBox, useLaunchGive } from '../components/LaunchGive'
import StayUpdated from '../components/StayUpdated'
import { CouponOffer } from './Coupon'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { deviceId, money, startCheckout, supabase, useStats, withCardFee } from '../lib/supabase'
import { recordScan } from '../lib/impact'
import { CampaignCard } from './Schools'
import { Notice, Spinner } from '../components/Layout'
import Support from './Support'
import { ProfileCard } from './Profile'
import { MessageCard } from '../components/SponsorMessage'
import SnowballScene from '../components/SnowballScene'
import WagonScene from '../components/WagonScene'
import HeartsScene from '../components/HeartsScene'

const MILESTONES = [10, 25, 50, 100]

function getLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    )
  })
}

function ImpactCard({ impact }) {
  return (
    <div className="mx-auto mt-6 max-w-sm rounded-2xl bg-ink p-4 text-white">
      {impact.first
        ? <p className="text-xl font-extrabold">Your first Us In It scan! 💛</p>
        : <p className="text-xl font-extrabold">You've helped {impact.monthPeople} {impact.monthPeople === 1 ? 'person' : 'people'} this month 💛</p>}
      <p className="mt-1 text-sm text-neutral-300">{impact.allScans} scan{impact.allScans === 1 ? '' : 's'} all-time · {impact.allPeople} {impact.allPeople === 1 ? 'person' : 'people'} helped. Only saved on this phone.</p>
    </div>
  )
}

export function ContentCard({ content, scanId }) {
  if (!content) return null
  if (content.type === 'campaign') return <CampaignCard c={content} />
  const click = () => scanId && supabase.rpc('record_click', { p_scan: scanId })
  if (content.type === 'house' && content.kind === 'positive') {
    return (
      <div className="rounded-2xl bg-orange p-6 text-ink">
        <p className="text-sm font-bold uppercase tracking-wide">A message for you</p>
        <p className="mt-2 text-2xl font-extrabold leading-snug">{content.body}</p>
        <p className="mt-3 font-bold">— Us In It</p>
      </div>
    )
  }
  if (content.ad_type === 'message') {
    return <MessageCard text={content.headline} signedBy={content.signed_by} mode={content.link_mode} linkText={content.link_text} url={content.button_url} onClick={click} />
  }
  const isPolitical = content.ad_type === 'political'
  const isEvent = content.ad_type === 'event'
  return (
    <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white text-ink dark:border-neutral-700 dark:bg-neutral-900 dark:text-white">
      {isPolitical && <div className="bg-ink px-4 py-1 text-xs font-bold tracking-wide text-white">PAID POLITICAL AD</div>}
      {content.type === 'house' && <div className="bg-ink px-4 py-1 text-xs font-bold tracking-wide text-orange">{content.kind === 'partner' ? 'FROM A NONPROFIT PARTNER' : 'FROM US IN IT'}</div>}
      {content.type === 'spotlight' && <div className="bg-ink px-4 py-1 text-xs font-bold tracking-wide text-orange">COMMUNITY SPOTLIGHT{content.business ? ` · ${String(content.business).toUpperCase()}` : ''}</div>}
      {content.ad_type === 'outreach' && <div className="bg-ink px-4 py-1 text-xs font-bold tracking-wide text-orange">FROM {String(content.from || '').toUpperCase()}{content.shared_by ? ` · SHARED BY ${String(content.shared_by).toUpperCase()}` : ''}</div>}
      {content.image_url && <img src={content.image_url} alt="" className="max-h-72 w-full object-cover" />}
      <div className="p-5">
        <p className="text-2xl font-extrabold leading-snug">{content.headline}</p>
        {content.body && <p className="mt-2 text-lg">{content.body}</p>}
        {isEvent && content.event_start && (
          <p className="mt-2 font-bold">
            {new Date(content.event_start).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
            {content.event_address ? ` · ${content.event_address}` : ''}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {content.button_url && (
            <a href={content.button_url} target="_blank" rel="noopener noreferrer" onClick={click} className="btn-orange">{content.button_text || 'Learn more'}</a>
          )}
          {isEvent && content.event_address && (
            <a href={`https://maps.google.com/?q=${encodeURIComponent(content.event_address)}`} target="_blank" rel="noopener noreferrer" className="btn-outline">Get directions</a>
          )}
          {isEvent && content.ticket_url && <a href={content.ticket_url} target="_blank" rel="noopener noreferrer" className="btn-outline">Get tickets</a>}
        </div>
        {isPolitical && content.political_committee && (
          <p className="muted mt-4 text-xs">Prepared and paid for by the {content.political_committee}{content.political_address ? `, ${content.political_address}` : ''}.</p>
        )}
      </div>
    {content.type === 'ad' && content.id && <CouponOffer adId={content.id} scanId={scanId} />}
    </div>
  )
}

function Confetti() {
  const items = ['🎉', '🧡', '✨', '🙌', '🎊', '⭐']
  return (
    <div className="confetti pointer-events-none absolute inset-x-0 bottom-0 h-40 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 18 }).map((_, i) => (
        <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.12}s` }}>{items[i % items.length]}</span>
      ))}
    </div>
  )
}

function TipPanel({ code, firstName, scanId, stats }) {
  const [amount, setAmount] = useState(300)
  const [other, setOther] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const s = stats?.settings || {}
  const cents = other ? Math.round(Number(other) * 100) : amount
  const onTop = s.tip_fee_model === 'added_on_top'
  const total = onTop ? withCardFee(cents, s) : cents
  const fee = onTop ? total - cents : Math.round(cents * (Number(s.stripe_fee_pct ?? 2.9) / 100)) + Number(s.stripe_fee_fixed_cents ?? 30)
  const platform = Math.round(cents * (Number(s.tip_platform_pct ?? 0) / 100))
  const gets = Math.max(0, cents - (onTop ? 0 : fee) - platform)
  async function tip() {
    setErr(null)
    if (!(cents >= 100)) return setErr('Tips start at $1.')
    setBusy(true)
    try { await startCheckout({ kind: 'tip', holder_code: code, amount_cents: cents, scan_id: scanId }) } catch (e) { setErr(e.message); setBusy(false) }
  }
  return (
    <div className="mt-3 rounded-2xl bg-neutral-100 p-4 dark:bg-neutral-800">
      <div className="grid grid-cols-4 gap-2">
        {[100, 300, 500, 1000].map((a) => (
          <button key={a} onClick={() => { setAmount(a); setOther('') }} className={`rounded-xl border-2 py-3 text-lg font-extrabold ${!other && amount === a ? 'border-orange bg-orange text-ink' : 'border-neutral-300 dark:border-neutral-600'}`}>${a / 100}</button>
        ))}
      </div>
      <input className="input mt-2" inputMode="decimal" placeholder="Other amount, like 7" value={other} onChange={(e) => setOther(e.target.value.replace(/[^0-9.]/g, ''))} aria-label="Other tip amount in dollars" />
      {cents >= 100 && (onTop
        ? <p className="mt-2 text-sm font-bold">Tip {money(cents)} + card fee {money(fee)} = {money(total)}. {firstName} gets {money(gets)}{platform > 0 ? ` (${s.tip_platform_pct}% helps run Us In It)` : ' (100% of your tip)'}. Not tax-deductible.</p>
        : <p className="mt-2 text-sm font-bold">{firstName} gets about {money(gets)}. {platform > 0 ? `Card fees and a ${s.tip_platform_pct}% Us In It fee come out first.` : 'Only the card fee comes out. Us In It keeps nothing.'} Not tax-deductible.</p>)}
      {err && <div className="mt-2"><Notice kind="error">{err}</Notice></div>}
      <button className="btn-orange mt-3 w-full" onClick={tip} disabled={busy}>{busy ? 'Opening checkout…' : `Tip ${money(cents || 0)}`}</button>
    </div>
  )
}

// Data only codes (the owner's own signs): never pay, kept apart from paid scans on the server.
// Shows one of three animated scenes (snowball, wagon, six people) in order by scan number:
// scan 1 snowball, 2 wagon, 3 six people, 4 snowball again, and so on. Plus the real number and the thank-you message.
const SCENES = [SnowballScene, WagonScene, HeartsScene]
function DataScan({ code }) {
  const [ready, setReady] = useState(false)
  const [num, setNum] = useState(null)
  const ran = useRef(false)
  useEffect(() => {
    if (ran.current) return
    ran.current = true
    ;(async () => {
      const loc = await getLocation()
      const { data } = await supabase.rpc('process_any_scan', { p_code: code, p_lat: loc?.lat ?? null, p_lng: loc?.lng ?? null, p_device: deviceId(), p_champ: null, p_acc: loc?.acc ?? null, p_geo: null })
      if (data?.scan_id) {
        const { data: n } = await supabase.rpc('data_scan_number', { p_scan: data.scan_id })
        if (typeof n === 'number') setNum(n)
      }
      setReady(true)
    })()
  }, [code])
  if (!ready) return <div className="mx-auto max-w-md px-4 py-16 text-center"><Spinner /><p className="muted mt-3">One moment…</p></div>
  const Scene = SCENES[(((typeof num === 'number' ? num : 1) - 1) % 3 + 3) % 3]
  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white text-ink dark:border-neutral-700 dark:bg-neutral-900 dark:text-white">
        <Scene />
        {num !== null && (
          <div className="flex justify-center pt-3">
            <span className="rounded-full bg-neutral-100 px-4 py-1 text-sm font-bold dark:bg-neutral-800">You are scan number {num}</span>
          </div>
        )}
        <p className="px-5 pt-3 text-center text-base leading-relaxed">❤️ Your scan helps prove a concept that lets locals earn money through the scans they receive</p>
        <p className="px-5 pb-5 pt-3 text-center"><Link to="/how" className="text-sm font-bold underline">Want to learn more?</Link></p>
      </div>
      <p className="muted mt-6 text-center text-xs">Do not use your phone while driving.</p>
    </div>
  )
}

export default function Scan() {
  const { code } = useParams()
  const [qs] = useSearchParams()
  const champ = qs.get('c')
  const stats = useStats()
  const giveOn = useLaunchGive()
  const [step, setStep] = useState('intro')
  const [res, setRes] = useState(null)
  const [impact, setImpact] = useState(null)
  const [error, setError] = useState(null)
  const [wait, setWait] = useState(5)
  const [panel, setPanel] = useState(null)
  const [holder, setHolder] = useState(null)
  const navTo = useNavigate()
  const started = useRef(false)
  const [viewId, setViewId] = useState(null)
  const viewLogged = useRef(false)
  // Give $3 only mode: save the scan as an unpaid view so Admin can see scans vs gifts.
  useEffect(() => {
    if (!holder?.give_only || viewLogged.current) return
    viewLogged.current = true
    supabase.rpc('log_give_view', { p_code: code, p_device: deviceId() }).then(({ data }) => setViewId(data || null))
  }, [holder, code])

  useEffect(() => {
    supabase.rpc('get_public_holder', { p_code: code }).then(({ data }) => {
      setHolder(data || false)
      // A starter code that nobody has claimed yet opens the claim page.
      if (!data) supabase.rpc('get_starter', { p_code: code }).then(({ data: st }) => { if (st && ['open', 'reserved'].includes(st.status)) navTo(`/claim/${code}`, { replace: true }) })
    })
  }, [code]) // eslint-disable-line react-hooks/exhaustive-deps

  async function go() {
    if (started.current) return
    started.current = true
    setStep('loading')
    const geo = fetch('/api/geo').then((r) => r.json()).then((j) => j.token || null).catch(() => null)
    const loc = await getLocation()
    const p_geo = await geo
    const { data, error: e } = await supabase.rpc('process_any_scan', { p_code: code, p_lat: loc?.lat ?? null, p_lng: loc?.lng ?? null, p_device: deviceId(), p_champ: champ || null, p_acc: loc?.acc ?? null, p_geo })
    if (e || !data) { setError('Something went wrong. Please try again.'); started.current = false; setStep('intro'); return }
    if (data.error === 'not_found') { setStep('notfound'); return }
    setRes(data)
    if (data && !data.error) setImpact(recordScan(code))
    if (data.opener) setStep('opener')
    else if (data.content) setStep('content')
    else setStep('none')
  }

  useEffect(() => {
    if (step === 'opener') { const t = setTimeout(() => setStep(res?.content ? 'content' : 'next'), 3000); return () => clearTimeout(t) }
    if (step === 'content') {
      setWait(5)
      const iv = setInterval(() => setWait((w) => (w <= 1 ? (clearInterval(iv), 0) : w - 1)), 1000)
      return () => clearInterval(iv)
    }
  }, [step, res])

  const name = res?.holder?.first_name || holder?.first_name || 'this holder'
  const tap = (opt) => res?.scan_id && supabase.rpc('record_tap', { p_scan: res.scan_id, p_option: opt })

  if (holder === false || step === 'notfound') {
    return <div className="mx-auto max-w-md px-4 py-16 text-center"><h1 className="h2">We couldn't find that code.</h1><p className="muted mt-2">Check the number on the sign and try again.</p></div>
  }

  if (holder?.data_only) return <DataScan code={code} />

  // "Give $3 only" mode (Admin main switch or this holder's own setting): just the $3 ask. No ad, no scan pay.
  if (holder?.give_only) {
    const gname = holder.first_name || 'this holder'
    return (
      <div className="mx-auto max-w-md px-4 py-6 text-center">
        {holder.photo_url && <img src={holder.photo_url} alt="" className="mx-auto mb-4 h-24 w-24 rounded-full object-cover" />}
        <p className="font-bold text-orange">{gname}'s Us In It code</p>
        <h1 className="h1 mt-1">Help {gname} today.</h1>
        <div className="text-left"><LaunchGiveBox code={code} firstName={gname} settings={stats?.settings} onStart={() => viewId && supabase.rpc('log_give_tap', { p_view: viewId })} /></div>
        <StayUpdated source="scan_give_only" holderCode={code} className="mt-4" />
        <p className="muted mt-4 text-xs">Us In It is a business, not a charity. Gifts are not tax-deductible.</p>
        <p className="muted mt-6 text-xs">Do not use your phone while driving.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md px-4 py-6">
      {step === 'intro' && (
        <div className="text-center">
          {holder?.photo_url && <img src={holder.photo_url} alt="" className="mx-auto mb-4 h-24 w-24 rounded-full object-cover" />}
          {holder?.perspective && <p className="mb-3 inline-block rounded-full bg-orange/15 px-3 py-1 text-sm font-bold">{holder.first_name} says: Today I'm {holder.perspective}</p>}
          <h1 className="h1">Allow location so {holder?.first_name || 'they'} get{holder?.first_name ? 's' : ''} paid for your scan.</h1>
          <p className="muted mt-3">Your location only checks that you scanned in an Us In It area. It isn't saved with your identity.</p>
          {error && <div className="mt-3"><Notice kind="error">{error}</Notice></div>}
          <button className="btn-orange mt-6 w-full py-4 text-lg" onClick={go} disabled={holder === null}>Continue</button>
          <p className="muted mt-6 text-xs">Do not use your phone while driving.</p>
        </div>
      )}

      {step === 'loading' && <Spinner label="Checking your scan…" />}

      {step === 'opener' && (
        <div className="rounded-2xl bg-ink p-6 text-white">
          <p className="text-3xl font-extrabold">You just helped {name} earn money. 🙌</p>
          <p className="mt-3 text-lg text-neutral-200">{res.opener}</p>
        </div>
      )}

      {step === 'content' && (
        <div>
          {res.earned && <p className="mb-3 text-xl font-extrabold">You just helped {name} earn money. 🙌</p>}
          <ContentCard content={res.content} scanId={res.scan_id} />
          <button className="btn-black mt-4 w-full" disabled={wait > 0} onClick={() => setStep('next')}>{wait > 0 ? `Continue in ${wait}` : 'Continue'}</button>
        </div>
      )}

      {step === 'none' && (
        <div>
          <div className="card">
            <p className="text-xl font-extrabold">{res.earned ? `You just helped ${name} earn money. 🙌` : 'Thanks for scanning!'}</p>
            <p className="mt-2">
              {`Thank you for scanning. Want to do even more for ${name}?`}
            </p>
          </div>
          <button className="btn-black mt-4 w-full" onClick={() => setStep('next')}>Continue</button>
        </div>
      )}

      {step === 'next' && (
        <div>
          {panel === 'meet' ? (
            <div>
              <button className="mb-3 font-bold underline" onClick={() => setPanel(null)}>← Back</button>
              <ProfileCard code={code} />
              <div className="mt-4 space-y-3">
                <button className="btn-orange w-full py-4 text-lg" onClick={() => { tap('tip'); setPanel('tip') }}>Tip {name}</button>
                <button className="btn-outline w-full py-4 text-lg" onClick={() => { tap('support'); setPanel('support') }}>Support Us In It</button>
                <button className="w-full py-3 font-bold text-neutral-500" onClick={() => { tap('done'); setStep('thanks') }}>Done</button>
              </div>
            </div>
          ) : panel === 'support' ? (
            <Support embedded onBack={() => setPanel(null)} />
          ) : (
            <>
              <h1 className="h1">Want to do more for {name}?</h1>
              <div className="mt-4 space-y-3">
                <button className="btn-orange w-full py-4 text-lg" onClick={() => { tap('tip'); setPanel(panel === 'tip' ? null : 'tip') }}>Tip {name}</button>
                {panel === 'tip' && <TipPanel code={code} firstName={name} scanId={res?.scan_id} stats={stats} />}
                {!holder?.give_hidden && giveOn?.on && <button className="btn-outline w-full border-orange py-4 text-lg" onClick={() => { tap('give3'); setPanel(panel === 'give3' ? null : 'give3') }}>Give $3 · $2 to {name}</button>}
                {panel === 'give3' && !holder?.give_hidden &&<LaunchGiveBox code={code} firstName={name} scanId={res?.scan_id} settings={stats?.settings} />}
                <button className="btn-black w-full py-4 text-lg" onClick={() => { tap('meet'); setPanel('meet') }}>Meet {name}</button>
                <button className="btn-outline w-full py-4 text-lg" onClick={() => { tap('support'); setPanel('support') }}>Support Us In It</button>
                <a href="/fund" className="block text-center text-sm font-bold underline">Or give once to the Community Fund</a>
                <button className="w-full py-3 font-bold text-neutral-500" onClick={() => { tap('done'); setStep('thanks') }}>Done</button>
              </div>
            </>
          )}
        </div>
      )}

      {step === 'thanks' && res && (
        <div className="relative text-center">
          {res.verified && MILESTONES.includes(res.count_today) && <Confetti />}
          {res.verified ? (
            <>
              <p className="text-3xl font-extrabold">You're {name}'s {ordinal(res.count_today)} scan today! 🎉</p>
              <p className="muted mt-1">(Tell {name}, they'd love to know!)</p>
              {MILESTONES.includes(res.count_today) && <p className="mt-3 text-xl font-extrabold text-orange">You just helped {name} hit {res.count_today} scans today!</p>}
              <div className="mx-auto mt-5 max-w-sm">
                <div className="h-3 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700"><div className="h-3 rounded-full bg-orange" style={{ width: `${Math.min(100, (res.count_today / res.goal) * 100)}%` }} /></div>
                <p className="mt-2 font-bold">{res.count_today >= res.goal ? `${name} reached today's goal of ${res.goal}!` : `Only ${res.goal - res.count_today} more to reach today's goal of ${res.goal}.`}</p>
              </div>
            </>
          ) : (
            <p className="text-3xl font-extrabold">Thank you for scanning. 🧡</p>
          )}
          {impact && <ImpactCard impact={impact} />}
          <button className="btn-black mt-6 w-full" onClick={() => { setStep('next'); setPanel('meet') }}>See {name}'s story</button>
          <p className="muted mt-6 text-xs">Do not use your phone while driving.</p>
        </div>
      )}
    </div>
  )
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}
