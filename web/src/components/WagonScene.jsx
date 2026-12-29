import { useMemo } from 'react'

// The animated "walking and pulling a wagon of hearts" scene for the data scan thank-you screen.
// Pure SVG + CSS (see the .wg- rules in index.css). Honors reduced motion.
export default function WagonScene() {
  const flakes = useMemo(() => Array.from({ length: 28 }).map((_, i) => {
    const s = 2 + Math.random() * 4
    return { key: i, left: `${Math.random() * 100}%`, size: s, dur: `${4 + Math.random() * 5}s`, delay: `${-Math.random() * 9}s` }
  }), [])

  return (
    <div className="sb-frame wg-frame">
      <svg viewBox="0 0 1344 756" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A person in an orange coat and hat walks down a snowy sidewalk pulling a red wagon full of hearts. The wheels turn and the hearts on top bounce.">
      <defs>
      <path id="wg-h" d="M0 28 C-40 0 -26 -32 0 -14 C26 -32 40 0 0 28Z"/>
      <g id="wg-flake"><line x1="-12" y1="0" x2="12" y2="0"/><line x1="-6" y1="-10" x2="6" y2="10"/><line x1="6" y1="-10" x2="-6" y2="10"/></g>
      </defs>
      <rect width="1344" height="756" fill="#c5dfe6"/>
      <g stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none">
      <use href="#wg-flake" x="981" y="164"/><use href="#wg-flake" x="313" y="266"/><use href="#wg-flake" x="629" y="301"/>
      </g>
      <path d="M703 192 l5 10 l10 5 l-10 5 l-5 10 l-5 -10 l-10 -5 l10 -5z" fill="#f08a4b"/>
      <path d="M402 266 l4 8 l8 4 l-8 4 l-4 8 l-4 -8 l-8 -4 l8 -4z" fill="#f08a4b"/>
      <path d="M987 366 l4 8 l8 4 l-8 4 l-4 8 l-4 -8 l-8 -4 l8 -4z" fill="#f08a4b"/>
      <circle cx="625" cy="213" r="4" fill="#e8693a"/><circle cx="955" cy="254" r="4" fill="#e8693a"/><circle cx="303" cy="341" r="4" fill="#f08a4b"/><circle cx="881" cy="122" r="4" fill="#f08a4b"/>

      <ellipse cx="250" cy="505" rx="90" ry="26" fill="#d6e8ee"/>
      <ellipse cx="1040" cy="500" rx="70" ry="24" fill="#d6e8ee"/>
      <g stroke="#7f9bb3" strokeWidth="5" strokeLinecap="round" fill="none">
      <path d="M213 505 L213 360 M213 420 L180 395 M213 400 L248 372 M213 450 L245 430"/>
      <path d="M1118 505 L1118 330 M1118 400 L1090 372 M1118 380 L1150 352 M1118 440 L1092 420"/>
      </g>
      <g stroke="#7f9bb3" strokeWidth="4" strokeLinecap="round" fill="none">
      <path d="M140 505 L140 445 M140 470 L118 450 M140 462 L162 440"/>
      <path d="M1190 505 L1190 440 M1190 470 L1168 450 M1190 462 L1212 438"/>
      </g>
      <g fill="#e8693a">
      <circle cx="118" cy="446" r="5"/><circle cx="162" cy="436" r="5"/><circle cx="140" cy="440" r="5"/>
      <circle cx="1168" cy="446" r="5"/><circle cx="1212" cy="434" r="5"/><circle cx="1190" cy="436" r="5"/>
      </g>

      <path d="M0 592 L0 522 C150 496 300 540 480 520 C700 494 900 526 1100 506 C1250 494 1344 520 1344 520 L1344 592Z" fill="#fff"/>
      <rect x="0" y="585" width="1344" height="120" fill="#dfe9ee"/>
      <g>
      <g className="wg-scroll" stroke="#c9d9e1" strokeWidth="3" fill="none">
      <path d="M0 585 L-50 660 M480 585 L430 660 M960 585 L910 660 M1440 585 L1390 660 M1920 585 L1870 660"/>
      </g>
      </g>
      <path d="M0 662 H1344" stroke="#c9d9e1" strokeWidth="3"/>
      <rect x="0" y="700" width="1344" height="56" fill="#cfdde5"/>
      <path d="M0 756 L0 650 C120 640 250 690 390 756Z" fill="#fff"/>
      <path d="M950 756 C1050 690 1200 640 1344 650 L1344 756Z" fill="#fff"/>
      <ellipse cx="470" cy="627" rx="150" ry="9" fill="#c5d6de"/>
      <ellipse cx="822" cy="627" rx="130" ry="9" fill="#c5d6de"/>

      <g>
      <path d="M610 565 L726 462" stroke="#2d3d5a" strokeWidth="7" strokeLinecap="round" fill="none"/>
      <circle cx="724" cy="460" r="11" stroke="#2d3d5a" strokeWidth="6" fill="none"/>
      <path d="M402 560 L380 598 M545 560 L562 598" stroke="#2d3d5a" strokeWidth="6" strokeLinecap="round" fill="none"/>

      <g fill="#d93b3b">
      <use href="#wg-h" transform="translate(365 478) scale(1.4)"/>
      <use href="#wg-h" transform="translate(575 474) scale(1.4)" fill="#e24a42"/>
      <use href="#wg-h" transform="translate(430 470) scale(1.5)" fill="#e24a42"/>
      <use href="#wg-h" transform="translate(515 478) scale(1.5)"/>
      <use href="#wg-h" transform="translate(395 438) scale(1.3)" fill="#ea5a45"/>
      <use href="#wg-h" transform="translate(548 440) scale(1.3)" fill="#d33a3a"/>
      <use href="#wg-h" transform="translate(455 452) scale(1.5)" fill="#f08a4b"/>
      <use href="#wg-h" transform="translate(505 438) scale(1.2)" fill="#d93b3b"/>
      <use href="#wg-h" transform="translate(430 418) scale(1.2)" fill="#e24a42"/>
      <use href="#wg-h" transform="translate(480 422) scale(1.1)" fill="#f08a4b"/>
      </g>

      <g transform="translate(418 392) scale(0.95)"><g className="wg-hop"><use href="#wg-h" fill="#d93b3b"/></g></g>
      <g transform="translate(470 380) scale(1.05)"><g className="wg-hop" style={{ animationDelay: '-.25s' }}><use href="#wg-h" fill="#ea5a45"/></g></g>
      <g transform="translate(528 390) scale(0.9)"><g className="wg-hop" style={{ animationDelay: '-.5s' }}><use href="#wg-h" fill="#f08a4b"/></g></g>
      <g transform="translate(568 402) scale(0.75)"><g className="wg-hop" style={{ animationDelay: '-.1s' }}><use href="#wg-h" fill="#d33a3a"/></g></g>
      <g transform="translate(352 430) scale(0.7)"><g className="wg-hop" style={{ animationDelay: '-.4s' }}><use href="#wg-h" fill="#e24a42"/></g></g>

      <g transform="translate(445 360) scale(0.5)"><g className="wg-float"><use href="#wg-h" fill="#ea5a45"/></g></g>
      <g transform="translate(545 366) scale(0.45)"><g className="wg-float" style={{ animationDelay: '-.9s' }}><use href="#wg-h" fill="#f08a4b"/></g></g>
      <g transform="translate(395 372) scale(0.4)"><g className="wg-float" style={{ animationDelay: '-1.6s' }}><use href="#wg-h" fill="#d93b3b"/></g></g>

      <path d="M328 497 H616 L600 556 Q599 562 592 562 H352 Q345 562 344 556 Z" fill="#e5453b"/>
      <rect x="322" y="491" width="300" height="15" rx="7.5" fill="#ef5a4a"/>
      <path d="M350 524 H590" stroke="#cf3a31" strokeWidth="3" strokeLinecap="round"/>

      <g transform="translate(380 598)">
      <circle r="32" fill="#2d3d5a"/><circle r="21" fill="#fff"/>
      <g className="wg-spin"><path d="M-21 0 H21 M0 -21 V21" stroke="#2d3d5a" strokeWidth="3"/><circle r="8" fill="#e5453b"/><circle cx="0" cy="-15" r="3" fill="#e5453b"/></g>
      </g>
      <g transform="translate(562 598)">
      <circle r="32" fill="#2d3d5a"/><circle r="21" fill="#fff"/>
      <g className="wg-spin"><path d="M-21 0 H21 M0 -21 V21" stroke="#2d3d5a" strokeWidth="3"/><circle r="8" fill="#e5453b"/><circle cx="0" cy="-15" r="3" fill="#e5453b"/></g>
      </g>
      </g>

      <g transform="translate(820 626) scale(1.7)">
      <g transform="translate(0 -85)">
      <g className="wg-legA">
      <line x1="0" y1="0" x2="0" y2="64" stroke="#243250" strokeWidth="26" strokeLinecap="round"/>
      <rect x="-15" y="48" width="30" height="14" rx="6" fill="#f1dcc0"/>
      <path d="M-14 60 h28 l8 12 q4 10 -6 12 h-38 q-6 -2 -4 -10z" fill="#a8672f"/>
      </g>
      <g className="wg-legB">
      <line x1="0" y1="0" x2="0" y2="64" stroke="#2d3d5a" strokeWidth="26" strokeLinecap="round"/>
      <rect x="-15" y="48" width="30" height="14" rx="6" fill="#f1dcc0"/>
      <path d="M-14 60 h28 l8 12 q4 10 -6 12 h-38 q-6 -2 -4 -10z" fill="#b8763a"/>
      </g>
      </g>

      <g className="wg-bob">
      <g transform="translate(12 -160)"><g className="wg-arm">
      <line x1="0" y1="0" x2="30" y2="62" stroke="#d9572f" strokeWidth="22" strokeLinecap="round"/>
      <circle cx="32" cy="68" r="14" fill="#c93f32"/>
      </g></g>

      <path d="M-32 -168 Q-34 -178 -24 -180 L22 -180 Q34 -178 34 -166 L38 -84 Q38 -76 30 -76 L-32 -76 Q-40 -76 -38 -84 Z" fill="#e8693a"/>
      <path d="M2 -172 V-80" stroke="#c9552c" strokeWidth="2.5"/>
      <path d="M8 -112 h22" stroke="#c9552c" strokeWidth="3" strokeLinecap="round"/>

      <g className="wg-scarf">
      <path d="M-26 -176 q-40 6 -62 30 l6 8 q30 -14 62 -22z" fill="#e2553a"/>
      <path d="M-86 -142 l-10 6 M-80 -136 l-10 8 M-72 -132 l-6 10" stroke="#e2553a" strokeWidth="3" strokeLinecap="round"/>
      </g>
      <ellipse cx="2" cy="-176" rx="38" ry="14" fill="#e2553a"/>

      <circle cx="8" cy="-208" r="30" fill="#f7cba5"/>
      <path d="M-20 -208 Q-18 -234 8 -238 Q36 -234 38 -206 Q30 -216 12 -214 Q-4 -212 -20 -208Z" fill="#1d2438"/>
      <path d="M-26 -214 Q-26 -260 10 -260 Q46 -260 46 -214 Z" fill="#e8693a"/>
      <rect x="-28" y="-224" width="76" height="22" rx="9" fill="#ef7b4d"/>
      <path d="M-16 -222 v18 M-4 -222 v18 M8 -222 v18 M20 -222 v18 M32 -222 v18" stroke="#d8582f" strokeWidth="2.5" strokeLinecap="round"/>
      <circle cx="10" cy="-270" r="13" fill="#f4b98a"/>
      <circle cx="24" cy="-206" r="3.4" fill="#1d2438"/>
      <circle cx="22" cy="-194" r="6.5" fill="#f29a8a" opacity="0.7"/>
      <path d="M24 -186 q8 6 16 0" stroke="#b4573f" strokeWidth="3" fill="none" strokeLinecap="round"/>

      <line x1="-24" y1="-160" x2="-54" y2="-100" stroke="#e8693a" strokeWidth="22" strokeLinecap="round"/>
      <circle cx="-56" cy="-97" r="14" fill="#c93f32"/>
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
