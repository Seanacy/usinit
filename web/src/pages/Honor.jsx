import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'

// /honor/:code is what the QR code on a printed "In honor of" card opens.
// HIDDEN on purpose: nothing links here, it is marked noindex, and it is not in the sitemap.
// One page design. It fills in from the card's random code. Numbers shown are the real counts.
function useNoIndex() {
  useEffect(() => {
    const m = document.createElement('meta')
    m.name = 'robots'; m.content = 'noindex, nofollow'
    document.head.appendChild(m)
    const t = document.title
    document.title = 'In honor of · Us In It'
    return () => { m.remove(); document.title = t }
  }, [])
}

const SOFT = ['baby', 'funeral', 'sympathy', 'get well']
const LABEL = {
  birthday: 'Happy birthday', mothers_day: "Mother's Day", christmas: 'Happy holidays', wedding: 'Congratulations',
  baby: 'Welcome to the world', anniversary: 'Happy anniversary', fathers_day: "Father's Day", graduation: 'Congratulations',
  thank_you: 'With thanks', funeral: 'In loving memory', sympathy: 'In loving memory', get_well: 'Thinking of you',
}

export default function Honor() {
  useNoIndex()
  const { code: raw } = useParams()
  const code = String(raw || '').toUpperCase()
  const [d, setD] = useState(null)
  useEffect(() => {
    setD(null)
    supabase.rpc('tribute_page', { p_code: code }).then(({ data }) => setD(data || { status: 'none' }))
  }, [code])

  if (!d) return <div className="min-h-[100dvh] bg-black" />
  if (d.status !== 'ok') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-black px-6 text-center text-white">
        <h1 className="text-2xl font-extrabold">This card wasn't found.</h1>
      </div>
    )
  }
  const soft = SOFT.includes(d.occasion)
  const bg = soft ? 'bg-[#f7f1e8] text-[#111111]' : 'bg-[#111111] text-[#fff4e6]'
  const accent = soft ? 'text-[#c2531a]' : 'text-[#F27022]'
  const funded = Number(d.scans_funded) || 0
  const done = Number(d.scans_delivered) || 0
  const finished = funded > 0 && done >= funded
  const word = d.wording === 'good energy' ? 'good energy' : 'blessings'

  return (
    <div className={`flex min-h-[100dvh] flex-col items-center justify-center px-6 py-12 text-center ${bg}`}>
      {d.is_test && <p className="mb-4 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">TEST CARD</p>}
      <p className={`text-sm font-extrabold uppercase tracking-widest ${accent}`}>{LABEL[d.occasion] || 'In honor of'}</p>
      <div className={`my-4 text-5xl ${accent}`} aria-hidden="true">♥</div>
      <p className="text-lg font-bold opacity-80">In honor of</p>
      <h1 className="mt-1 max-w-md break-words text-4xl font-extrabold leading-tight sm:text-5xl">{d.honoree}</h1>
      {d.message && <p className="mt-6 max-w-md whitespace-pre-line text-xl leading-relaxed">{d.message}</p>}
      {d.from_name && <p className="mt-6 text-lg font-bold">From {d.from_name}</p>}

      <div className={`mt-10 w-full max-w-sm rounded-2xl border-2 p-5 ${soft ? 'border-[#111111]/20' : 'border-white/20'}`}>
        {funded > 0 ? (
          <>
            <p className="text-4xl font-extrabold">{done} <span className="text-xl opacity-70">of {funded}</span></p>
            <p className="mt-1 font-bold">{finished ? 'All scans delivered.' : 'scans delivered so far'}</p>
            <p className="mt-3 text-sm leading-relaxed opacity-80">
              Every scan is a real local person scanning the code of an unsheltered person, who earns when it happens. This card sends {word} into the world in {d.honoree}'s name.
            </p>
          </>
        ) : (
          <p className="text-sm leading-relaxed opacity-80">This card sends {word} into the world in {d.honoree}'s name through Us In It.</p>
        )}
      </div>
      <a href="https://usinit.com" className={`mt-8 text-sm font-bold underline ${accent}`}>usinit.com</a>
    </div>
  )
}
