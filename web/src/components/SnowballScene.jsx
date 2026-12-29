import { useMemo } from 'react'

// The animated "walking up the hill, pushing a snowball" scene for the data scan thank-you screen.
// Pure SVG + CSS (see the .sb- rules in index.css). Honors reduced motion.
export default function SnowballScene() {
  const flakes = useMemo(() => Array.from({ length: 32 }).map((_, i) => {
    const s = 2 + Math.random() * 4
    return { key: i, left: `${Math.random() * 100}%`, size: s, dur: `${4 + Math.random() * 5}s`, delay: `${-Math.random() * 9}s` }
  }), [])

  return (
    <div className="sb-frame">
      <svg viewBox="0 0 1344 756" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A person in a red winter hat and orange coat walks up a snowy hill, pushing a big snowball with a red heart on it">
        <rect width="1344" height="756" fill="#bcd9e6" />
        <path d="M588 150 l6 12 l12 6 l-12 6 l-6 12 l-6 -12 l-12 -6 l12 -6z" fill="#e9563f" />
        <path d="M990 228 l4 8 l8 4 l-8 4 l-4 8 l-4 -8 l-8 -4 l8 -4z" fill="#f59a3b" />
        <path d="M236 388 l4 8 l8 4 l-8 4 l-4 8 l-4 -8 l-8 -4 l8 -4z" fill="#f59a3b" />
        <circle cx="1052" cy="182" r="6" fill="#e9563f" />
        <path d="M0 560 C200 500 420 520 640 570 L640 756 L0 756Z" fill="#e3eff6" />
        <path d="M700 440 C900 380 1150 360 1344 380 L1344 756 L700 756Z" fill="#d4e6f1" />

        <g transform="translate(110 612)">
          <ellipse cx="0" cy="-86" rx="30" ry="40" fill="#e9f3f9" />
          <path d="M0 0 L0 -70 M0 -30 L-18 -50 M0 -40 L18 -62" stroke="#3f5f86" strokeWidth="6" strokeLinecap="round" fill="none" />
        </g>
        <g transform="translate(196 590)">
          <ellipse cx="0" cy="-60" rx="22" ry="28" fill="#e9f3f9" />
          <path d="M0 0 L0 -50 M0 -22 L-14 -38" stroke="#3f5f86" strokeWidth="5" strokeLinecap="round" fill="none" />
        </g>
        <g transform="translate(1130 342)">
          <ellipse cx="0" cy="-86" rx="30" ry="40" fill="#e9f3f9" />
          <path d="M0 0 L0 -70 M0 -30 L-18 -50 M0 -40 L18 -62" stroke="#3f5f86" strokeWidth="6" strokeLinecap="round" fill="none" />
        </g>
        <g transform="translate(1240 314)">
          <ellipse cx="0" cy="-60" rx="22" ry="28" fill="#e9f3f9" />
          <path d="M0 0 L0 -50 M0 -22 L-14 -38" stroke="#3f5f86" strokeWidth="5" strokeLinecap="round" fill="none" />
          <circle cx="-14" cy="-40" r="5" fill="#f59a3b" />
          <circle cx="12" cy="-52" r="5" fill="#f59a3b" />
        </g>

        <rect x="0" y="700" width="1344" height="56" fill="#fff" />
        <g transform="translate(470 520) rotate(-14.6)">
          <rect x="-900" y="0" width="2800" height="900" fill="#fff" />
          <g className="sb-scroll">
            <g id="sb-patches">
              <ellipse cx="60" cy="40" rx="70" ry="8" fill="#dbe9f2" />
              <ellipse cx="300" cy="95" rx="90" ry="10" fill="#dbe9f2" />
              <ellipse cx="520" cy="30" rx="60" ry="7" fill="#dbe9f2" />
              <ellipse cx="700" cy="75" rx="80" ry="9" fill="#dbe9f2" />
            </g>
            <use href="#sb-patches" x="-800" />
            <use href="#sb-patches" x="800" />
            <use href="#sb-patches" x="1600" />
          </g>

          <ellipse cx="330" cy="8" rx="175" ry="16" fill="#cfe0ec" opacity="0.85" />
          <g transform="translate(330 -190)">
            <circle r="190" fill="#fff" stroke="#d5e5ef" strokeWidth="5" />
            <g className="sb-spin">
              <path d="M-130 -60 A145 145 0 0 1 -30 -140" stroke="#dcebf4" strokeWidth="12" strokeLinecap="round" fill="none" />
              <path d="M90 130 A150 150 0 0 1 -40 150" stroke="#dcebf4" strokeWidth="12" strokeLinecap="round" fill="none" />
              <path d="M130 -20 A130 130 0 0 1 110 60" stroke="#dcebf4" strokeWidth="10" strokeLinecap="round" fill="none" />
            </g>
            <g transform="translate(70 -80)"><g className="sb-beat"><path d="M0 28 C-40 0 -26 -32 0 -14 C26 -32 40 0 0 28Z" fill="#f2604b" /></g></g>
          </g>

          <g transform="translate(0 -90)">
            <g className="sb-legA">
              <line x1="0" y1="0" x2="0" y2="80" stroke="#27406a" strokeWidth="30" strokeLinecap="round" />
              <path d="M-14 74 h28 v10 h-28z" fill="#f0d3a5" />
              <ellipse cx="10" cy="92" rx="24" ry="13" fill="#9a5c27" />
            </g>
            <g className="sb-legB">
              <line x1="0" y1="0" x2="0" y2="80" stroke="#2f4a73" strokeWidth="30" strokeLinecap="round" />
              <path d="M-14 74 h28 v10 h-28z" fill="#f0d3a5" />
              <ellipse cx="10" cy="92" rx="24" ry="13" fill="#b5702f" />
            </g>
          </g>

          <g className="sb-bob">
            <line x1="20" y1="-167" x2="146" y2="-150" stroke="#e08a2c" strokeWidth="26" strokeLinecap="round" />
            <circle cx="150" cy="-150" r="17" fill="#c93f32" />
            <g transform="rotate(12 0 -90)">
              <rect x="-28" y="-178" width="58" height="96" rx="18" fill="#f59a3b" />
              <path d="M-12 -122 h24" stroke="#d97d22" strokeWidth="5" strokeLinecap="round" />
              <g className="sb-scarf">
                <path d="M-14 -172 q-30 8 -52 26 q-6 4 0 8 q24 -4 54 -18z" fill="#d9473a" />
                <path d="M-18 -182 q24 16 52 0 l4 20 q-30 14 -60 0z" fill="#e0523f" />
              </g>
              <circle cx="8" cy="-208" r="27" fill="#f7c9a4" />
              <path d="M28 -210 q8 4 10 14 q-8 -2 -12 -6z" fill="#6b3f26" />
              <ellipse cx="10" cy="-224" rx="34" ry="26" fill="#e9563f" />
              <path d="M-14 -220 l8 -8 l8 8 l8 -8 l8 8 l8 -8 l8 8" stroke="#f4b842" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="-26" y="-214" width="72" height="16" rx="8" fill="#c94632" />
              <circle cx="10" cy="-252" r="12" fill="#e9563f" />
              <circle cx="24" cy="-200" r="3.4" fill="#3b2a20" />
              <circle cx="22" cy="-190" r="6" fill="#f2a28c" opacity="0.7" />
              <path d="M24 -184 q8 6 15 0" stroke="#b4573f" strokeWidth="3" fill="none" strokeLinecap="round" />
            </g>
            <line x1="22" y1="-165" x2="151" y2="-128" stroke="#f59a3b" strokeWidth="26" strokeLinecap="round" />
            <circle cx="156" cy="-128" r="17" fill="#e04a3a" />
          </g>
        </g>
      </svg>
      <div className="sb-snow" aria-hidden="true">
        {flakes.map((f) => (
          <div key={f.key} className="sb-flake" style={{ left: f.left, width: f.size, height: f.size, animationDuration: f.dur, animationDelay: f.delay }} />
        ))}
      </div>
    </div>
  )
}
