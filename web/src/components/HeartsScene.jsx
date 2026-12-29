import { useMemo } from 'react'

// Six people holding up a big heart that rocks like a seesaw, for the data scan thank-you screen.
// Pure SVG + CSS (see the .hv- rules in index.css). Honors reduced motion.
// Each hand position (hx, hy) sits on the heart's lower edge; `a` is how far that hand moves up/down
// as the heart tips (3.5 degrees), so every arm stretches and bends to keep holding it.
const HEART = 'M672 190 C650 98 570 70 460 76 C350 82 285 150 290 235 C294 310 330 345 400 368 C490 396 590 402 672 412 C754 402 854 396 944 368 C1014 345 1050 310 1054 235 C1059 150 994 82 884 76 C774 70 694 98 672 190 Z'

const PEOPLE = [
  { x: 347, coat: '#c0392b', pants: '#e07a3f', hat: '#e8693a', cuff: '#f6e3b4', scarf: '#f0a830', skin: '#f6c9a0', boot: '#6b3a2a', mit: '#c0392b', hair: null,
    arms: [{ s: -1, hx: -22, hy: -365, a: -21.2 }, { s: 1, hx: 60, hy: -322, a: -16.2 }] },
  { x: 477, coat: '#e9a23b', pants: '#5a3326', hat: '#d9453a', cuff: '#f6e3b4', scarf: '#c0392b', skin: '#f1c19c', boot: '#b8602c', mit: '#c0392b', hair: { c: '#6b3d22', t: 'long' },
    arms: [{ s: -1, hx: -58, hy: -318, a: -15.5 }, { s: 1, hx: 58, hy: -296, a: -8.4 }] },
  { x: 607, coat: '#d9672f', pants: '#c94a3a', hat: '#e9a23b', cuff: '#e8693a', scarf: '#c0392b', skin: '#8a5a3c', boot: '#f6e3b4', mit: '#6b3a2a', hair: { c: '#2a1a14', t: 'curly' },
    arms: [{ s: -1, hx: -58, hy: -294, a: -7.5 }, { s: 1, hx: 58, hy: -281, a: -0.4 }] },
  { x: 737, coat: '#ee5b2e', pants: '#c8352f', hat: '#d9453a', cuff: '#f6e3b4', scarf: '#f0a830', skin: '#f6c9a0', boot: '#6b3a2a', mit: '#f6e3b4', hair: { c: '#6b3d22', t: 'long' },
    arms: [{ s: -1, hx: -58, hy: -281, a: 0.4 }, { s: 1, hx: 58, hy: -294, a: 7.5 }] },
  { x: 867, coat: '#d98a35', pants: '#6b3a2a', hat: '#c43a32', cuff: '#f6e3b4', scarf: '#b3302a', skin: '#f1c19c', boot: '#b8602c', mit: '#4a2a1e', hair: null, ush: true,
    arms: [{ s: -1, hx: -58, hy: -296, a: 8.4 }, { s: 1, hx: 58, hy: -318, a: 15.5 }] },
  { x: 997, coat: '#ee7b3e', pants: '#f0b24a', hat: '#d9453a', cuff: '#f6e3b4', scarf: '#f6e3b4', skin: '#8a5a3c', boot: '#c0392b', mit: '#f0b24a', hair: { c: '#2a1a14', t: 'short' },
    arms: [{ s: -1, hx: -60, hy: -322, a: 16.2 }, { s: 1, hx: 22, hy: -365, a: 21.2 }] },
]

const SY = -226 // shoulder height

function Person({ d }) {
  return (
    <g transform={`translate(${d.x} 700)`}>
      <g>
        <rect x="-30" y="-104" width="26" height="88" rx="6" fill={d.pants} />
        <rect x="4" y="-104" width="26" height="88" rx="6" fill={d.pants} />
        <rect x="-35" y="-22" width="33" height="22" rx="9" fill={d.boot} />
        <rect x="2" y="-22" width="33" height="22" rx="9" fill={d.boot} />
      </g>
      {d.arms.map((m) => {
        const sx = m.s * 40
        const H = Math.abs(m.hy - SY)
        const k = (m.a / H).toFixed(4)
        const cx = m.s * (Math.max(Math.abs(m.hx), 40) + 24)
        return (
          <g key={m.s}>
            <g className="hv-armS" style={{ transformOrigin: `${sx}px ${SY}px`, '--k': k }}>
              <path d={`M${sx} ${SY} Q${cx} ${(SY + m.hy) / 2} ${m.hx} ${m.hy}`} stroke={d.coat} strokeWidth="26" strokeLinecap="round" fill="none" />
            </g>
            <g className="hv-mit" style={{ '--a': `${m.a}px` }}>
              <circle cx={m.hx} cy={m.hy} r="15" fill={d.mit} />
              <rect x={m.hx - 12} y={m.hy + 8} width="24" height="9" rx="4" fill={d.cuff} />
            </g>
          </g>
        )
      })}
      <path d="M-46 -232 Q-48 -244 -34 -246 L34 -246 Q48 -244 46 -232 L56 -108 Q56 -98 46 -98 L-46 -98 Q-56 -98 -56 -108 Z" fill={d.coat} />
      <path d="M0 -244 V-100" stroke="rgba(0,0,0,.14)" strokeWidth="2.5" />
      <path d="M-46 -118 H-32 M32 -118 H46" stroke="rgba(0,0,0,.12)" strokeWidth="3" strokeLinecap="round" />
      <rect x="-27" y="-250" width="54" height="17" rx="8" fill={d.scarf} />
      <rect x="6" y="-242" width="16" height="60" rx="7" fill={d.scarf} />
      <g className="hv-sway" style={{ transformOrigin: '0px -240px' }}>
        {d.hair?.t === 'long' && (
          <>
            <rect x="-33" y="-284" width="14" height="56" rx="7" fill={d.hair.c} />
            <rect x="19" y="-284" width="14" height="56" rx="7" fill={d.hair.c} />
            <ellipse cx="0" cy="-272" rx="30" ry="20" fill={d.hair.c} />
          </>
        )}
        {d.hair?.t === 'curly' && [[-24, -262], [24, -262], [-18, -282], [18, -282], [0, -288]].map((c, i) => (
          <circle key={i} cx={c[0]} cy={c[1]} r="13" fill={d.hair.c} />
        ))}
        {d.hair?.t === 'short' && <ellipse cx="0" cy="-268" rx="29" ry="26" fill={d.hair.c} />}
        {d.ush && (
          <>
            <rect x="-36" y="-284" width="14" height="42" rx="7" fill={d.hat} />
            <rect x="22" y="-284" width="14" height="42" rx="7" fill={d.hat} />
            <circle cx="-29" cy="-238" r="5" fill={d.cuff} />
            <circle cx="29" cy="-238" r="5" fill={d.cuff} />
          </>
        )}
        <circle cx="0" cy="-262" r="27" fill={d.skin} />
        <circle cx="-9" cy="-262" r="2.8" fill="#2a1a14" />
        <circle cx="9" cy="-262" r="2.8" fill="#2a1a14" />
        <circle cx="-15" cy="-252" r="5" fill="#f29a8a" opacity=".55" />
        <circle cx="15" cy="-252" r="5" fill="#f29a8a" opacity=".55" />
        <path d="M-8 -253 Q0 -245 8 -253" stroke="#7a3a2a" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <path d="M-29 -272 Q-29 -306 0 -306 Q29 -306 29 -272 Z" fill={d.hat} />
        <rect x="-31" y="-282" width="62" height="15" rx="7" fill={d.cuff} />
        <circle cx="0" cy="-309" r="9" fill={d.cuff} />
      </g>
    </g>
  )
}

export default function HeartsScene() {
  const flakes = useMemo(() => Array.from({ length: 28 }).map((_, i) => {
    const s = 2 + Math.random() * 4
    return { key: i, left: `${Math.random() * 100}%`, size: s, dur: `${4 + Math.random() * 5}s`, delay: `${-Math.random() * 9}s` }
  }), [])

  return (
    <div className="sb-frame hv-frame">
      <svg viewBox="0 0 1344 756" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Six people in winter coats and hats hold up a big red heart. The heart rocks left and right like a seesaw and their arms follow it.">
        <rect width="1344" height="756" fill="#b9d9e4" />
        <path className="hv-twinkle" d="M165 352 l5 11 l11 5 l-11 5 l-5 11 l-5 -11 l-11 -5 l11 -5z" fill="#f0a24b" />
        <path className="hv-twinkle" style={{ animationDelay: '-1s' }} d="M1105 95 l4 9 l9 4 l-9 4 l-4 9 l-4 -9 l-9 -4 l9 -4z" fill="#e8693a" />
        <circle cx="244" cy="103" r="6" fill="#e8564a" />
        <circle cx="1165" cy="180" r="6" fill="#f0a24b" />
        <circle cx="208" cy="296" r="4" fill="#e8564a" />
        <circle cx="623" cy="83" r="4" fill="#f0a24b" />
        <circle cx="1125" cy="539" r="5" fill="#e8564a" />
        <circle cx="1170" cy="470" r="5" fill="#f0a24b" />
        <path d="M0 756 L0 668 C250 628 520 650 760 640 C1000 630 1200 640 1344 646 L1344 756Z" fill="#f4f9fb" />
        <ellipse cx="660" cy="705" rx="470" ry="11" fill="#d7e8ee" />
        <path className="hv-heart" fill="#e8564a" d={HEART} />
        {PEOPLE.map((d) => <Person key={d.x} d={d} />)}
      </svg>
      <div className="sb-snow" aria-hidden="true">
        {flakes.map((f) => (
          <div key={f.key} className="sb-flake" style={{ left: f.left, width: f.size, height: f.size, animationDuration: f.dur, animationDelay: f.delay }} />
        ))}
      </div>
    </div>
  )
}
