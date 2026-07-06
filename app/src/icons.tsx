import type { SVGProps } from 'react'
import type { Screen } from './types'

/**
 * Line-icon set + logo, ported from the twin landing page so the app and the
 * marketing site share one visual vocabulary. Stroke uses currentColor, so an
 * icon inherits its parent's text color; pass `size` to scale.
 */
type IconProps = SVGProps<SVGSVGElement> & { size?: number }

const base = ({ size = 18, ...props }: IconProps) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  ...props,
})

export const IconToday = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 1.8" />
  </svg>
)
export const IconCapture = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 3v11" /><path d="m8 10 4 4 4-4" />
    <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </svg>
)
export const IconAsk = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M21 15a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z" />
    <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 2.5" /><path d="M12 16.5h.01" />
  </svg>
)
export const IconWiki = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="5" cy="6" r="2" /><circle cx="19" cy="6" r="2" /><circle cx="12" cy="18" r="2.4" />
    <path d="M6.6 7.4 10.6 16m6.8-8.6L13.4 16M7 6h10" />
  </svg>
)
export const IconTasks = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 6.5 6 8.5 9.5 5" /><path d="M4 16.5 6 18.5 9.5 15" />
    <path d="M13 7h7M13 17h7" />
  </svg>
)
export const IconCalendar = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 9h18M8 3v4M16 3v4" /><path d="M8 14h3" />
  </svg>
)
export const IconHealth = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.4-7 10-7 10z" />
    <path d="M8.5 11h2l1 2 1.5-4 1 2h1.5" />
  </svg>
)
export const IconMaintain = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4l-5 5a1.5 1.5 0 0 0 2.1 2.1l5-5a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.1-.6-.6-2.1z" />
  </svg>
)
export const IconSettings = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" />
  </svg>
)
export const IconScout = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /><path d="M11 8v6M8 11h6" />
  </svg>
)
export const IconResearch = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4" /><path d="M9 12h6M9 16h4" />
  </svg>
)
export const IconMoon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5" />
  </svg>
)
export const IconSun = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
  </svg>
)
export const IconArrow = (p: IconProps) => (
  <svg {...base(p)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
)
export const IconRefresh = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M3 21v-5h5" />
  </svg>
)
export const IconPlus = (p: IconProps) => (
  <svg {...base(p)}><path d="M12 5v14M5 12h14" /></svg>
)
export const IconCheck = (p: IconProps) => (
  <svg {...base(p)}><path d="m4 12 5 5L20 6" /></svg>
)
export const IconInbox = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 12h5l2 3h4l2-3h5" /><path d="M5 5h14l3 7v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z" />
  </svg>
)
export const IconMenu = (p: IconProps) => (
  <svg {...base(p)}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
)
export const IconClose = (p: IconProps) => (
  <svg {...base(p)}><path d="M6 6l12 12M18 6 6 18" /></svg>
)
export const IconTrash = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13" />
  </svg>
)
export const IconEdit = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
  </svg>
)
export const IconSync = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 6h11a4 4 0 0 1 0 8H8" /><path d="m10 4-2 2 2 2" />
    <path d="M20 18H9a4 4 0 0 1 0-8h7" /><path d="m14 20 2-2-2-2" />
  </svg>
)

/** Which line icon fronts each screen in the nav. */
export const SCREEN_ICON: Record<Screen, (p: IconProps) => JSX.Element> = {
  today: IconToday, capture: IconCapture, ask: IconAsk, wiki: IconWiki, tasks: IconTasks,
  calendar: IconCalendar, health: IconHealth, maintain: IconMaintain, settings: IconSettings,
}

/**
 * twin mark: a DNA double-helix that doubles as a knowledge graph. Two sine
 * backbones a half-phase apart twist around a central axis; colored nodes sit
 * at each crossing. Ported from the landing page LogoMark.
 */
export function LogoMark({ size = 22 }: { size?: number }) {
  const TOP = 3, BOT = 29, AMP = 6.2, CX = 16, TURNS = 2
  const k = (Math.PI * 2 * TURNS) / (BOT - TOP)
  const xAt = (y: number, back = false) => CX + (back ? -1 : 1) * AMP * Math.sin(k * (y - TOP))
  const strand = (back: boolean) => {
    let d = ''
    for (let y = TOP; y <= BOT + 0.001; y += 0.6) d += `${d ? 'L' : 'M'} ${xAt(y, back).toFixed(2)} ${y.toFixed(2)} `
    return d.trim()
  }
  const period = (BOT - TOP) / TURNS
  const rungYs: number[] = []
  for (let n = 0; n < TURNS; n++) rungYs.push(TOP + period * (n + 0.25), TOP + period * (n + 0.75))
  const nodeColors = ['#a9c5a0', '#e6b566', '#8fb3d9', '#d97757']
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" aria-hidden>
      {rungYs.map((y, i) => (
        <line key={`r${i}`} x1={xAt(y)} y1={y} x2={xAt(y, true)} y2={y} stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.1" />
      ))}
      <path d={strand(false)} stroke="#86ab7c" strokeOpacity="0.95" strokeWidth="1.7" strokeLinecap="round" />
      <path d={strand(true)} stroke="#d97757" strokeOpacity="0.95" strokeWidth="1.7" strokeLinecap="round" />
      {rungYs.map((y, i) => (
        <g key={`n${i}`}>
          <circle cx={xAt(y)} cy={y} r="2" fill={nodeColors[i % nodeColors.length]} />
          <circle cx={xAt(y, true)} cy={y} r="2" fill={nodeColors[(i + 2) % nodeColors.length]} />
        </g>
      ))}
      <circle cx={CX} cy={TOP} r="1.7" fill="#e6b566" />
      <circle cx={CX} cy={BOT} r="1.7" fill="#e6b566" />
    </svg>
  )
}
