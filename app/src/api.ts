// Client for the dev-server twin bridge (see app/server/twin-api.mjs).
export interface Status { inbox: number; chats: number; pages: number; tracked: number }
export interface Capture { file: string; ts: string; source: string; project: string | null; status: string; body: string }
export interface Reminder { title: string; due: string | null; list: string; dueISO?: string | null; priority?: number }
export interface Activity { ts: string; kind: string; text: string; detail: string }
export interface PageBlock { isH?: boolean; isP?: boolean; isBullet?: boolean; isTl?: boolean; text?: string; date?: string }
export interface WikiTreeDomain { key: string; label: string; pages: { name: string; pinned: boolean }[] }
export interface WikiPage { found: boolean; name: string; title: string; domain: string; tags: string[]; pinned: boolean; blocks: PageBlock[] }
export interface RegistryEntry { path: string; name: string; status: string }
export interface DoctorGroup { label: string; rows: { text: string; mark: string }[] }
export interface CalEvent { title: string; start: string; end: string; allDay: boolean; calendar: string; location?: string | null; url?: string | null }
export interface Finding { title: string; why: string; when: string; where: string; url: string; score: number; pushed?: boolean }
export interface Briefing { mostImportant?: string; schedule?: { time: string; what: string; prep?: string }[]; reminders?: { title: string; list?: string; due?: string; priority?: string }[]; projectPulse?: { project: string; status: string; next: string }[] }
export interface Today { date: string; briefing: Briefing | null; findings: Finding[] }
export interface HealthDay { date: string; metrics: Record<string, number>; sleep: Record<string, number> | null; workouts: { name: string; minutes: number | null }[] }
export interface HealthMetric { name: string; latest: number | null; d7: number | null; d30: number | null }
export interface HealthSignal { kind: string; severity: number; text: string }
export interface Health {
  ok: boolean; error?: string
  generated?: string | null; days_stored?: number
  latest?: HealthDay | null; metrics?: HealthMetric[]; timeline?: HealthDay[]
  coach?: { line: string; signals: HealthSignal[] }; patterns?: string[]
}

export interface Weather { ok: boolean; tempF: number; hiF: number; loF: number; code: number; isDay: boolean; desc: string; label: string }
export interface Engine { ok: boolean; provider: 'claude' | 'codex'; fallback: 'claude' | 'codex' | null; source: string; error?: string | null }

// WMO weather-code to a natural lowercase phrase (for prose) + Title-case label (for the chip).
function wmoDesc(code: number): string {
  if (code === 0) return 'clear'
  if (code === 1) return 'mostly clear'
  if (code === 2) return 'partly cloudy'
  if (code === 3) return 'overcast'
  if (code === 45 || code === 48) return 'foggy'
  if (code >= 51 && code <= 57) return 'drizzly'
  if (code >= 61 && code <= 67) return 'rainy'
  if (code >= 71 && code <= 77) return 'snowy'
  if (code >= 80 && code <= 82) return 'showery'
  if (code >= 85 && code <= 86) return 'snowy'
  if (code >= 95) return 'stormy'
  return 'mild'
}

async function getJSON<T>(path: string): Promise<T> {
  const r = await fetch('/api/' + path)
  if (!r.ok) throw new Error('GET ' + path + ' → ' + r.status)
  return r.json() as Promise<T>
}
async function postJSON<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return r.json() as Promise<T>
}

export const api = {
  status: () => getJSON<Status>('status'),
  reminders: () => getJSON<{ ok: boolean; reminders: Reminder[]; error?: string }>('reminders'),
  reminderLists: () => getJSON<{ ok: boolean; lists: string[] }>('reminders/lists'),
  captures: () => getJSON<{ captures: Capture[] }>('captures'),
  activity: () => getJSON<{ activity: Activity[] }>('activity'),
  wikiTree: () => getJSON<{ domains: WikiTreeDomain[] }>('wiki/tree'),
  wikiPage: (name: string) => getJSON<WikiPage>('wiki/page?name=' + encodeURIComponent(name)),
  profile: () => getJSON<{ priorities: string[] }>('profile'),
  today: () => getJSON<Today>('today'),
  health: () => getJSON<Health>('health'),
  registry: () => getJSON<{ registry: RegistryEntry[] }>('registry'),
  config: () => getJSON<{ config: string }>('config'),
  engine: () => getJSON<Engine>('engine'),
  doctor: () => getJSON<{ groups: DoctorGroup[] }>('doctor'),
  calendar: (days = 7) => getJSON<{ ok: boolean; events: CalEvent[]; error?: string }>('calendar?days=' + days),
  search: (q: string) => getJSON<{ ok: boolean; output: string }>('search?q=' + encodeURIComponent(q)),

  // Weather comes straight from Open-Meteo (free, no key, CORS-open). Location defaults to
  // New York City by default; change LAT/LON to your own location.
  weather: async (): Promise<Weather> => {
    const LAT = 40.7128, LON = -74.0060
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&timezone=auto&forecast_days=1`
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error('weather ' + r.status)
      const d = await r.json()
      const code = d.current?.weather_code ?? 0
      const desc = wmoDesc(code)
      return {
        ok: true, code, isDay: !!d.current?.is_day, desc,
        label: desc.charAt(0).toUpperCase() + desc.slice(1),
        tempF: Math.round(d.current?.temperature_2m ?? 0),
        hiF: Math.round(d.daily?.temperature_2m_max?.[0] ?? 0),
        loF: Math.round(d.daily?.temperature_2m_min?.[0] ?? 0),
      }
    } catch { return { ok: false, code: -1, isDay: true, desc: '', label: '', tempF: 0, hiF: 0, loF: 0 } }
  },

  capture: (text: string) => postJSON<{ ok: boolean; output: string }>('capture', { text }),
  reminderAdd: (title: string, due = '', list = '') => postJSON<{ ok: boolean; error?: string }>('reminder', { action: 'add', title, due, list }),
  reminderDone: (match: string) => postJSON<{ ok: boolean; error?: string }>('reminder', { action: 'done', match }),
  reminderEdit: (match: string, title: string) => postJSON<{ ok: boolean; error?: string }>('reminder', { action: 'edit', match, title }),
  reminderDelete: (match: string) => postJSON<{ ok: boolean; error?: string }>('reminder', { action: 'delete', match }),
  reminderMove: (match: string, list: string) => postJSON<{ ok: boolean; error?: string }>('reminder', { action: 'move', match, list }),
  listCreate: (list: string) => postJSON<{ ok: boolean; error?: string }>('reminder', { action: 'mklist', list }),
  listRename: (list: string, title: string) => postJSON<{ ok: boolean; error?: string }>('reminder', { action: 'renamelist', list, title }),
  listDelete: (list: string, target: string) => postJSON<{ ok: boolean; error?: string }>('reminder', { action: 'dellist', list, target }),
  setPriorities: (priorities: string[]) => postJSON<{ ok: boolean }>('priorities', { priorities }),
  setRegistry: (path: string, status: string, name?: string) => postJSON<{ ok: boolean }>('registry', { path, status, name }),
  setEngine: (provider: 'claude' | 'codex') => postJSON<Engine>('engine', { provider }),
  setEngineFallback: (fallback: 'claude' | 'codex' | 'off') => postJSON<Engine>('engine', { fallback }),
  ask: (q: string) => postJSON<{ ok: boolean; answer: string; error?: string }>('ask', { q }),
  job: (name: string) => postJSON<{ ok: boolean; output: string; error?: string }>('job?name=' + name, {}),
}
