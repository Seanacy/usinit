import { useState } from 'react'
import { Swatches } from './KindnessParts'
import { FONTS, PAGE_COLORS, cleanLink } from '../lib/kindness'

export function FontSelect({ id, value, onChange }) {
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {FONTS.map((f, i) => <option key={f.name} value={i}>{f.name}</option>)}
    </select>
  )
}


// Up to 3 links. The Host types the words from their message that should be clickable, and where it goes.
export function LinkBox({ message, links, onChange }) {
  const upd = (i, k, v) => onChange(links.map((l, j) => (j === i ? { ...l, [k]: v } : l)))
  return (
    <div className="space-y-3 rounded-2xl border border-neutral-300 p-3 dark:border-neutral-700">
      <div>
        <p className="label mb-0">Add a link (optional)</p>
        <p className="muted text-sm">Add a button like "Book me" under your message. Or type a word that is already in your message, and that word becomes the link.</p>
      </div>
      {links.map((l, i) => {
        const t = String(l.t || '').trim()
        const inMsg = t && message.toLowerCase().includes(t.toLowerCase())
        const ok = !!cleanLink(l.u)
        return (
          <div key={i} className="space-y-2 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-800">
            <label className="block" htmlFor={`lt${i}`}><span className="label">Button name or word</span>
              <input id={`lt${i}`} className="input text-lg" maxLength={40} value={l.t || ''} onChange={(e) => upd(i, 't', e.target.value)} placeholder="Book me" /></label>
            {t && !inMsg && <p className="text-sm font-bold text-green-700 dark:text-green-400">This shows as a button under your message.</p>}
            {t && inMsg && <p className="text-sm font-bold text-green-700 dark:text-green-400">This word is in your message, so the word becomes the link.</p>}
            <label className="block" htmlFor={`lu${i}`}><span className="label">Where it goes</span>
              <input id={`lu${i}`} className="input text-lg" inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={300} value={l.u || ''} onChange={(e) => upd(i, 'u', e.target.value)} placeholder="yourshop.com/book" /></label>
            <p className="muted text-sm">{!String(l.u || '').trim() ? 'Type a web address, a phone number, or an email.' : ok ? 'Looks good.' : 'That does not look like a web address, phone number or email.'}</p>
            <button type="button" className="btn-outline py-2" onClick={() => onChange(links.filter((_, j) => j !== i))}>Remove this link</button>
          </div>
        )
      })}
      {links.length < 3 && <button type="button" className="btn-outline w-full py-2" onClick={() => onChange([...links, { t: '', u: '' }])}>+ Add a link</button>}
    </div>
  )
}

// Every message page field: business name, message, link, who said it, photo.
// Used on the claim page and on the Host page.
function Section({ id, title, hint, open, setOpen, children }) {
  const on = open === id
  return (
    <div className="rounded-2xl border border-neutral-300 dark:border-neutral-700">
      <button type="button" aria-expanded={on} onClick={() => setOpen(on ? '' : id)} className="flex w-full items-center justify-between px-4 py-3 text-left">
        <span className="text-lg font-bold">{title}{hint && <span className="muted ml-2 text-sm font-normal">{hint}</span>}</span>
        <span aria-hidden className="text-2xl font-bold">{on ? '\u2212' : '+'}</span>
      </button>
      {on && <div className="space-y-4 px-4 pb-4">{children}</div>}
    </div>
  )
}

export function MessageFields({ d, set, busy, addPhoto, removePhoto }) {
  const [open, setOpen] = useState('name')
  return (
    <div className="space-y-3">
      <Section id="name" title="Business name" open={open} setOpen={setOpen}>
        <label className="block" htmlFor="bn"><span className="label">Business name</span>
          <input id="bn" className="input text-lg" maxLength={30} value={d.business_name || ''} onChange={(e) => set('business_name', e.target.value)} /></label>
        <div><span className="label">Business name color</span><Swatches list={PAGE_COLORS} value={d.biz_color} onPick={(c) => set('biz_color', c)} label="Business name color" /></div>
        <div><label className="label" htmlFor="bf">Business name font</label><FontSelect id="bf" value={d.biz_font} onChange={(v) => set('biz_font', v)} /></div>
      </Section>

      <Section id="msg" title="Your message" open={open} setOpen={setOpen}>
        <label className="block" htmlFor="m"><span className="label">Your message <span className="muted font-normal">({(d.message || '').length}/120)</span></span>
          <textarea id="m" rows={3} className="input text-lg" maxLength={120} value={d.message || ''} onChange={(e) => set('message', e.target.value)} /></label>
        <div><label className="label" htmlFor="mf">Message font</label><FontSelect id="mf" value={d.msg_font} onChange={(v) => set('msg_font', v)} /></div>
      </Section>

      <Section id="link" title="Add a link" hint="optional" open={open} setOpen={setOpen}>
        <LinkBox message={d.message || ''} links={d.links || []} onChange={(l) => set('links', l)} />
      </Section>

      <Section id="by" title="Who said it" open={open} setOpen={setOpen}>
        <label className="block" htmlFor="by"><span className="label">Who said it</span>
          <input id="by" className="input text-lg" maxLength={30} value={d.said_by || ''} onChange={(e) => set('said_by', e.target.value)} placeholder="Marcus, owner" /></label>
        <div><label className="label" htmlFor="byf">Who said it font</label><FontSelect id="byf" value={d.by_font} onChange={(v) => set('by_font', v)} /></div>
      </Section>

      <Section id="photo" title="Photo" hint="optional" open={open} setOpen={setOpen}>
        <div className="space-y-2">
          <span className="label">Photo behind your message</span>
          <div className="flex gap-2">
            <label className="btn-outline flex-1 cursor-pointer py-2">{d.photo_url ? 'Change photo' : 'Add a photo'}
              <input type="file" accept="image/*" className="hidden" onChange={addPhoto} disabled={busy} /></label>
            {d.photo_url && <button type="button" className="btn-outline py-2" onClick={removePhoto} disabled={busy}>Remove</button>}
          </div>
          {d.photo_url && (
            <div className="flex items-center gap-3">
              <label htmlFor="fade" className="text-sm font-bold">Fade</label>
              <input id="fade" type="range" min={55} max={85} step={5} className="flex-1" value={d.fade} onChange={(e) => set('fade', Number(e.target.value))} />
              <span className="w-10 text-right text-sm font-bold">{d.fade}%</span>
            </div>
          )}
          <p className="muted text-sm">The photo fades on its own so your message stays easy to read. Watch the preview at the top as you slide.</p>
        </div>
      </Section>
    </div>
  )
}

// Checks the links a Host typed. Returns { error } or { links }.
export function readLinks(d) {
  const rows = (d.links || []).filter((l) => String(l.t || '').trim() || String(l.u || '').trim())
  const bad = rows.find((l) => !String(l.t || '').trim() || !cleanLink(l.u))
  if (bad) return { error: 'Check your links. Each one needs the words to click and a web address, phone number or email.' }
  return { links: rows.map((l) => ({ t: String(l.t).trim(), u: cleanLink(l.u) })) }
}
