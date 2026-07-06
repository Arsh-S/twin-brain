import type { Mode, Direction } from './types'

/**
 * twin design tokens: shared visual language with the landing page.
 * Identity: warm near-black ink (dark) / warm paper (light), a sage primary
 * (living memory), clay (engine warmth), amber (signal), sky (discovery).
 * Instrument Serif display over Geist, JetBrains Mono for chrome + code.
 * Both modes are first-class: the toggle is a deliberate choice, not a downgrade.
 */
type Palette = {
  bg: string; panel: string; surface: string; surface2: string
  text: string; text2: string; text3: string; border: string
  accent: string; accentFg: string
  clay: string; amber: string; sky: string
  dot: string; grain: string
}

const dark: Palette = {
  bg: '#08090a', panel: '#0c0d0f', surface: '#101114', surface2: '#17191d',
  text: '#f7f6f3', text2: '#9b9a94', text3: '#64645f', border: '#212327',
  accent: '#86ab7c', accentFg: '#0a0b0c',
  clay: '#d97757', amber: '#e6b566', sky: '#8fb3d9',
  dot: 'color-mix(in oklab, #ede9e0 8%, transparent)', grain: '.03',
}
const light: Palette = {
  bg: '#ece6da', panel: '#e6e0d2', surface: '#faf7f0', surface2: '#f1ece0',
  text: '#1b1a16', text2: '#57544b', text3: '#8b867a', border: '#dcd4c4',
  accent: '#5c8850', accentFg: '#faf7f0',
  clay: '#b05a38', amber: '#a9782e', sky: '#4a76a3',
  dot: 'color-mix(in oklab, #1b1a16 7%, transparent)', grain: '.02',
}

/**
 * Apply the theme by writing CSS custom properties onto the root element.
 * Direction B ("Console") tightens radii, drops shadows, and swaps the display
 * font to mono for a terminal-leaning feel. Everything else reads the tokens.
 */
export function applyTheme(root: HTMLElement, mode: Mode, direction: Direction, _accentBase: string) {
  const P = mode === 'dark' ? dark : light
  let surface = P.surface, surface2 = P.surface2, border = P.border
  if (direction === 'B') {
    if (mode === 'light') { surface = '#f6f2e8'; surface2 = '#efe9dc'; border = '#d3ccbb' }
    else { surface = '#141519'; surface2 = '#1c1e22'; border = '#26282d' }
  }
  const set = (k: string, v: string) => root.style.setProperty(k, v)
  set('--bg', P.bg); set('--panel', P.panel); set('--surface', surface); set('--surface-2', surface2)
  set('--text', P.text); set('--text-2', P.text2); set('--text-3', P.text3); set('--border', border)
  set('--accent', P.accent); set('--accent-fg', P.accentFg)
  set('--clay', P.clay); set('--amber', P.amber); set('--sky', P.sky); set('--warn', P.clay)

  // tinted backgrounds + hairline variants for each accent
  set('--accent-weak', `color-mix(in oklab, ${P.accent} 15%, ${surface})`)
  set('--accent-line', `color-mix(in oklab, ${P.accent} 42%, ${border})`)
  set('--clay-weak', `color-mix(in oklab, ${P.clay} 14%, ${surface})`)
  set('--amber-weak', `color-mix(in oklab, ${P.amber} 15%, ${surface})`)
  set('--sky-weak', `color-mix(in oklab, ${P.sky} 14%, ${surface})`)
  set('--warn-weak', `color-mix(in oklab, ${P.clay} 14%, ${surface})`)

  set('--dot', P.dot); set('--grain', P.grain)
  set('--radius', direction === 'B' ? '6px' : '14px')
  set('--radius-sm', direction === 'B' ? '4px' : '9px')
  set('--shadow', direction === 'B'
    ? 'none'
    : (mode === 'dark'
      ? '0 1px 2px rgba(0,0,0,.5), 0 20px 50px -22px rgba(0,0,0,.7)'
      : '0 1px 2px rgba(42,40,35,.05), 0 16px 40px -20px rgba(42,40,35,.22)'))
  set('--glow', mode === 'dark'
    ? 'radial-gradient(closest-side, color-mix(in oklab, #86ab7c 16%, transparent), transparent)'
    : 'radial-gradient(closest-side, color-mix(in oklab, #5c8850 12%, transparent), transparent)')
  set('--font-display', direction === 'B'
    ? "'JetBrains Mono', ui-monospace, monospace"
    : "'Geist', system-ui, sans-serif")
  set('--font-ui', "'Geist', system-ui, sans-serif")
  set('--font-mono', "'JetBrains Mono', ui-monospace, monospace")
  set('--row-pad', '11px')
  root.style.background = P.bg
  root.style.color = P.text
}
