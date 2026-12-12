// Sponsor messages: a kind message that a person, church, group, band or business pays to show on scans.
// The message is saved in ads.headline, the link in ads.button_url, plus signed_by, link_mode ('none' | 'words' | 'sentence') and link_text.

// Ready-made messages. Picking one of these (with no link) is the simple path. Anything else is a custom message.
export const READY_MESSAGES = [
  'You matter more than you know.',
  'Someone in this city is rooting for you today.',
  'Be kind to yourself today. You are doing better than you think.',
  'Hard days do not last. You are stronger than this moment.',
  'Today is a good day to start fresh.',
  'You belong here.',
  'Your smile could be the best part of someone\'s day.',
  'Take a deep breath. You have got this.',
  'Small kindness changes big things. Thank you for yours.',
  'You are seen, you are loved, and you are not alone.',
]
export const NAME_CHOICES = ['Good Samaritan', 'A Friend', 'Someone Who Cares']
export const MESSAGE_MAX = 150
export const isReady = (text) => READY_MESSAGES.includes(String(text || '').trim())

// Blank sponsor fields, mixed into an ad form.
export const blankMessage = { message: READY_MESSAGES[0], custom: false, signed_by: 'A Friend', link_url: '', link_mode: 'none', link_text: '' }

// Check the fields. Returns an error sentence, or null when it's fine.
export function checkMessage(m) {
  const text = String(m.message || '').trim()
  if (!text) return 'Pick a message or write your own.'
  if (text.length > MESSAGE_MAX) return `Keep your message to ${MESSAGE_MAX} letters.`
  if (!String(m.signed_by || '').trim()) return 'Add a name, or tap one of the choices.'
  if (m.link_mode !== 'none') {
    if (!/^https?:\/\/\S+\.\S+/i.test(String(m.link_url || '').trim())) return 'Your link must start with https://'
    if (m.link_mode === 'words') {
      const w = String(m.link_text || '').trim()
      if (!w) return 'Type the words that should be the link.'
      if (!text.toLowerCase().includes(w.toLowerCase())) return 'The link words must be in your message, spelled the same way.'
    }
  }
  return null
}

// Turn the form fields into the ad row fields.
export function messageRow(m) {
  const mode = m.link_mode === 'words' || m.link_mode === 'sentence' ? m.link_mode : 'none'
  return {
    headline: String(m.message).trim().slice(0, MESSAGE_MAX),
    signed_by: String(m.signed_by).trim().slice(0, 60),
    link_mode: mode,
    link_text: mode === 'words' ? String(m.link_text).trim().slice(0, 80) : null,
    button_url: mode === 'none' ? null : String(m.link_url).trim().slice(0, 500),
    button_text: null, body: null, image_url: null,
  }
}

// Turn a saved ad back into form fields.
export function messageFields(a) {
  const text = a?.headline || ''
  return {
    message: text || READY_MESSAGES[0], custom: !!text && !isReady(text),
    signed_by: a?.signed_by || 'A Friend', link_url: a?.button_url || '',
    link_mode: a?.link_mode || 'none', link_text: a?.link_text || '',
  }
}

// The message with its link: on the chosen words, on the whole message, or no link.
export function MessageText({ text, mode, linkText, url, onClick, className = '' }) {
  const a = (children) => <a href={url} target="_blank" rel="noopener noreferrer" onClick={onClick} className="underline decoration-2 underline-offset-4">{children}</a>
  if (!url || !mode || mode === 'none') return <span className={className}>{text}</span>
  if (mode === 'sentence') return <span className={className}>{a(text)}</span>
  const i = linkText ? text.toLowerCase().indexOf(String(linkText).toLowerCase()) : -1
  if (i < 0) return <span className={className}>{text}</span>
  return <span className={className}>{text.slice(0, i)}{a(text.slice(i, i + linkText.length))}{text.slice(i + linkText.length)}</span>
}

// What people see when they scan. Used on the scan page and in previews.
export function MessageCard({ text, signedBy, mode, linkText, url, onClick, preview = false }) {
  return (
    <div className="rounded-2xl bg-orange p-6 text-ink">
      <p className="text-sm font-bold uppercase tracking-wide">A message for you</p>
      <p className="mt-2 text-2xl font-extrabold leading-snug">
        <MessageText text={text || 'Your message'} mode={mode} linkText={linkText} url={preview ? (url || '#') : url} onClick={preview ? (e) => e.preventDefault() : onClick} />
      </p>
      <p className="mt-3 font-bold">From {signedBy || 'your name'}</p>
    </div>
  )
}

// The form fields: message, name, link.
export function MessageFields({ m, setM }) {
  const set = (k) => (e) => setM({ ...m, [k]: e.target.value })
  return (
    <div className="space-y-5">
      <div>
        <p className="label">1. Pick a message</p>
        <div className="mt-1 space-y-2">
          {READY_MESSAGES.map((t) => (
            <button type="button" key={t} onClick={() => setM({ ...m, message: t, custom: false })}
              className={`w-full rounded-xl border-2 p-3 text-left font-bold ${!m.custom && m.message === t ? 'border-orange bg-orange/10' : 'border-neutral-300 dark:border-neutral-600'}`}>{t}</button>
          ))}
          <button type="button" onClick={() => setM({ ...m, custom: true, message: m.custom ? m.message : '' })}
            className={`w-full rounded-xl border-2 p-3 text-left font-bold ${m.custom ? 'border-orange bg-orange/10' : 'border-neutral-300 dark:border-neutral-600'}`}>✏️ Write my own</button>
        </div>
        {m.custom && (
          <label className="mt-2 block"><span className="label">Your message ({String(m.message || '').length}/{MESSAGE_MAX})</span>
            <textarea className="input" rows={3} maxLength={MESSAGE_MAX} value={m.message} onChange={set('message')} placeholder="You are loved. Come say hi at Dan's coffee shop." />
            <span className="muted text-xs">Messages you write yourself are checked by Us In It before they show.</span>
          </label>
        )}
      </div>

      <div>
        <p className="label">2. Name</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {NAME_CHOICES.map((n) => (
            <button type="button" key={n} onClick={() => setM({ ...m, signed_by: n })} className={m.signed_by === n ? 'btn-black py-2' : 'btn-outline py-2'}>{n}</button>
          ))}
        </div>
        <label className="mt-2 block"><span className="sr-only">Name</span>
          <input className="input" maxLength={60} value={m.signed_by} onChange={set('signed_by')} placeholder="Alex, Lutheran Church" aria-label="Name" />
        </label>
      </div>

      <div>
        <p className="label">3. Add a link (optional)</p>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {[['none', 'No link'], ['words', 'A few words'], ['sentence', 'Whole message']].map(([k, l]) => (
            <button type="button" key={k} onClick={() => setM({ ...m, link_mode: k })} className={m.link_mode === k ? 'btn-black py-2 text-sm' : 'btn-outline py-2 text-sm'}>{l}</button>
          ))}
        </div>
        {m.link_mode !== 'none' && (
          <div className="mt-2 space-y-2">
            <label className="block"><span className="label">Link to your shop or page</span><input className="input" inputMode="url" value={m.link_url} onChange={set('link_url')} placeholder="https://" /></label>
            {m.link_mode === 'words' && (
              <label className="block"><span className="label">Which words should be the link?</span><input className="input" maxLength={80} value={m.link_text} onChange={set('link_text')} placeholder="Dan's coffee shop" />
                <span className="muted text-xs">Type them exactly as they are in your message.</span></label>
            )}
            <p className="muted text-xs">Links are checked by Us In It before they show.</p>
          </div>
        )}
      </div>
    </div>
  )
}
