// Dev-server bridge: turns the twin CLI + wiki files into a small JSON API the app fetches.
// Runs only under `npm run dev` (Node middleware). The browser never shells out itself.
import { execFile } from 'node:child_process'
import { readFile, writeFile, readdir, rm } from 'node:fs/promises'
import { resolve, dirname, join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir, tmpdir } from 'node:os'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const WIKI = join(REPO, 'wiki')
const INBOX = join(REPO, 'raw-sources', 'inbox')
const TWIN = join(REPO, 'bin', 'twin')
const REM = join(REPO, 'bin', 'twin-rem.swift')
// Codesigned .app bundle whose Info.plist declares a calendar usage string, so it
// holds its own TCC grant. A bare execFile of the binary attributes TCC to the
// launchd parent (denied); launching the bundle via `open` routes through
// LaunchServices so the read runs under the bundle's own calendar grant. The app
// writes JSON to an outFile (stdout isn't captured through `open`). Build: bin/build-twin-cal.sh
const CALAPP = join(REPO, 'bin', 'TwinCal.app')

// Augment PATH so child tools (swift, qmd, claude, git) resolve regardless of how vite was launched.
const ENV = {
  ...process.env,
  PATH: [process.env.PATH, `${homedir()}/.cargo/bin`, '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'].filter(Boolean).join(':'),
}

function run(cmd, args, timeout = 30000) {
  return new Promise((res) => {
    const child = execFile(cmd, args, { cwd: REPO, env: ENV, timeout, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      res({ ok: !err, stdout: stdout || '', stderr: stderr || '', code: err?.code ?? 0 })
    })
    // Close stdin right away so CLIs that read piped input (twin ask -> claude) don't
    // stall ~3s waiting on it and print a "no stdin data received" warning into stdout.
    child.stdin?.end()
  })
}
const twin = (...a) => run(TWIN, a)
const swift = (...a) => run('swift', a)

const DOMAINS = ['projects', 'learning', 'personal', 'concepts', 'people']

// ---------- parsers ----------
function parseFrontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text)
  if (!m) return { fm: {}, body: text }
  const fm = {}
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':')
    if (i === -1) continue
    const k = line.slice(0, i).trim()
    let v = line.slice(i + 1).trim()
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map(s => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
    else v = v.replace(/^["']|["']$/g, '')
    fm[k] = v
  }
  return { fm, body: m[2] }
}

// Markdown body -> render blocks the app understands.
function bodyToBlocks(body) {
  const out = []
  for (const raw of body.split('\n')) {
    const line = raw.replace(/\s+$/, '')
    if (!line.trim()) continue
    let m
    if ((m = /^#{1,6}\s+(.*)$/.exec(line))) { out.push({ isH: true, text: m[1] }); continue }
    if ((m = /^[-*]\s+\[(\d{4}-\d{2}-\d{2})\]\s+(.*)$/.exec(line))) { out.push({ isTl: true, date: m[1], text: m[2] }); continue }
    if ((m = /^[-*]\s+(.*)$/.exec(line))) { out.push({ isBullet: true, text: m[1] }); continue }
    if ((m = /^>\s?(.*)$/.exec(line))) { out.push({ isP: true, text: m[1] }); continue }
    out.push({ isP: true, text: line })
  }
  return out
}

async function listMd(dir) {
  try { return (await readdir(dir)).filter(f => f.endsWith('.md')) } catch { return [] }
}

// ---------- route handlers ----------
async function getStatus() {
  const r = await twin('status')
  const num = (label) => { const m = new RegExp(label + '\\s*:\\s*(\\d+)').exec(r.stdout); return m ? parseInt(m[1], 10) : 0 }
  return { inbox: num('inbox unprocessed'), chats: num('chats unprocessed'), pages: num('wiki pages'), tracked: num('tracked projects') }
}

async function getCalendar(days) {
  const n = Math.max(1, parseInt(days, 10) || 7)
  const out = join(tmpdir(), `twin-cal-${n}.json`)
  await rm(out, { force: true }).catch(() => {})
  // `open` launches TwinCal.app via LaunchServices so the calendar read runs under
  // the bundle's TCC grant; the app writes JSON to `out`. We poll for that file
  // because `open -W` doesn't reliably block on this fast-exiting LSUIElement app.
  await run('open', [CALAPP, '--args', String(n), out])
  let raw = null
  for (let i = 0; i < 40; i++) {
    try { const t = await readFile(out, 'utf8'); if (t) { raw = t; break } } catch {}
    await new Promise(r => setTimeout(r, 150))
  }
  if (!raw) return { ok: false, error: 'calendar read timed out', events: [] }
  let parsed
  try { parsed = JSON.parse(raw) } catch { return { ok: false, error: 'calendar parse failed', events: [] } }
  if (!Array.isArray(parsed)) return { ok: false, error: (parsed && parsed.error) || 'calendar read failed', events: [] }
  // de-dupe identical (title,start) across overlapping calendars
  const seen = new Set()
  const events = parsed.filter(e => { const k = e.title + '|' + e.start; if (seen.has(k)) return false; seen.add(k); return true })
  return { ok: true, events }
}

async function getReminders() {
  // Prefer the enriched JSON mode (title/list/due/dueISO/priority) so the app can rank by
  // due date + Apple's native priority. Fall back to the legacy plaintext parse if it fails.
  const j = await swift(REM, 'list', '--json')
  if (j.ok) {
    try {
      const arr = JSON.parse(j.stdout.trim())
      if (Array.isArray(arr)) {
        return { ok: true, reminders: arr.map(x => ({
          title: x.title, list: x.list, due: x.due ?? null,
          dueISO: x.dueISO ?? null, priority: typeof x.priority === 'number' ? x.priority : 0,
        })) }
      }
    } catch { /* fall through to plaintext */ }
  }
  const r = await swift(REM, 'list')
  if (!r.ok) return { ok: false, error: (r.stderr || 'reminders read failed').trim(), reminders: [] }
  const reminders = []
  for (const line of r.stdout.split('\n')) {
    const m = /^- (.*?)(?:\s+\(due (.+?)\))?\s+\[(.+?)\]\s*$/.exec(line.trim())
    if (m) reminders.push({ title: m[1], due: m[2] || null, list: m[3], dueISO: null, priority: 0 })
  }
  return { ok: true, reminders }
}

async function getReminderLists() {
  const r = await swift(REM, 'lists')
  const lists = r.ok ? r.stdout.split('\n').map(l => l.trim()).filter(Boolean) : []
  return { ok: r.ok, lists }
}

async function getCaptures() {
  const files = (await listMd(INBOX)).sort().reverse()
  const out = []
  for (const f of files) {
    try {
      const { fm, body } = parseFrontmatter(await readFile(join(INBOX, f), 'utf8'))
      out.push({ file: f, ts: fm.captured || '', source: fm.source || 'cli', project: fm.project || null, status: fm.status || 'unprocessed', body: body.trim() })
    } catch { /* skip unreadable */ }
  }
  return { captures: out }
}

async function getActivity() {
  let text = ''
  try { text = await readFile(join(REPO, 'log.md'), 'utf8') } catch { return { activity: [] } }
  const out = []
  for (const line of text.split('\n')) {
    const m = /^##\s*\[(.+?)\]\s*(.*)$/.exec(line)
    if (!m) continue
    const ts = (m[1].split(' ')[1] || m[1]).trim()
    const rest = m[2]
    const parts = rest.split('|')
    const head = parts[0].trim()
    const kind = head.split(/\s+/)[0]
    let text2 = parts.length > 1 ? parts.slice(1).join('|').trim() : head
    let detail = ''
    const arrow = text2.indexOf('->')
    if (arrow !== -1) { detail = text2.slice(arrow + 2).trim(); text2 = text2.slice(0, arrow).trim() }
    out.push({ ts, kind, text: text2, detail })
  }
  return { activity: out.reverse() }
}

async function getWikiTree() {
  const labelOf = { projects: 'Projects', learning: 'Learning', personal: 'Personal', concepts: 'Concepts', people: 'People' }
  const domains = []
  for (const d of DOMAINS) {
    const files = (await listMd(join(WIKI, d))).filter(f => !f.endsWith('-moc.md') && f !== 'index.md')
    const names = []
    for (const f of files) {
      const name = basename(f, '.md')
      let pinned = false
      try { pinned = /pinned:\s*true/.test(await readFile(join(WIKI, d, f), 'utf8')) } catch { /* */ }
      names.push({ name, pinned })
    }
    domains.push({ key: d, label: labelOf[d], pages: names.sort((a, b) => a.name.localeCompare(b.name)) })
  }
  return { domains }
}

async function getWikiPage(name) {
  for (const d of DOMAINS) {
    try {
      const text = await readFile(join(WIKI, d, name + '.md'), 'utf8')
      const { fm, body } = parseFrontmatter(text)
      const title = (/^#\s+(.+)$/m.exec(body)?.[1]) || name
      const bodyNoH1 = body.replace(/^#\s+.+$/m, '')
      return { found: true, name, title, domain: fm.domain || d, tags: Array.isArray(fm.tags) ? fm.tags : (fm.tags ? [fm.tags] : []), pinned: fm.pinned === 'true' || fm.pinned === true, blocks: bodyToBlocks(bodyNoH1) }
    } catch { /* try next domain */ }
  }
  return { found: false, name, title: name, domain: 'wiki', tags: ['missing'], pinned: false, blocks: [{ isP: true, text: 'Page not found in the wiki yet.' }] }
}

async function getProfile() {
  try {
    const text = await readFile(join(WIKI, 'personal', 'profile.md'), 'utf8')
    const sec = /##\s*Priorities now\s*\n([\s\S]*?)(?:\n##\s|\n*$)/i.exec(text)
    const lines = sec ? sec[1].split('\n') : []
    const pris = []
    for (const l of lines) {
      const m = /^\s*\d+\.\s+(.*)$/.exec(l)
      if (m) { const v = m[1].trim(); pris.push(/^_?\(.*\)_?$/.test(v) ? '' : v) }
    }
    while (pris.length < 3) pris.push('')
    return { priorities: pris.slice(0, 3) }
  } catch { return { priorities: ['', '', ''] } }
}

async function setPriorities(p) {
  const file = join(WIKI, 'personal', 'profile.md')
  let text
  try { text = await readFile(file, 'utf8') } catch { return { ok: false, error: 'profile.md not found' } }
  const block = `## Priorities now\n1. ${p[0] || '_(fill in your #1 focus this week)_'}\n2. ${p[1] || '_(second)_'}\n3. ${p[2] || '_(third)_'}\n`
  if (/##\s*Priorities now/i.test(text)) text = text.replace(/##\s*Priorities now\s*\n(?:.*\n?)*?(?=\n##\s|$)/i, block + '\n')
  else text += '\n' + block
  await writeFile(file, text)
  return { ok: true }
}

async function getToday() {
  // The morning briefing job + the discovery scout write generated/today.json.
  // Only surface it if it is from today (a stale day rolls over to an empty feed).
  const empty = { date: '', briefing: null, findings: [] }
  try {
    const doc = JSON.parse(await readFile(join(REPO, 'generated', 'today.json'), 'utf8'))
    const todayStr = new Date().toLocaleDateString('en-CA') // YYYY-MM-DD, local
    if (doc.date !== todayStr) return { ...empty, date: todayStr }
    return { date: doc.date, briefing: doc.briefing ?? null, findings: Array.isArray(doc.findings) ? doc.findings : [] }
  } catch { return empty }
}

async function getHealth() {
  // twin-health.py emits the whole dashboard payload as one JSON blob
  // (latest snapshot, 7d/30d baselines, timeline, coach signals, patterns).
  // Deterministic Python is the single source of truth; we just pass it through.
  const r = await twin('health', 'json')
  if (!r.ok) return { ok: false, error: (r.stderr || 'health read failed').trim(), metrics: [], timeline: [] }
  try {
    const d = JSON.parse(r.stdout.trim() || '{}')
    return { ok: true, ...d }
  } catch (e) {
    return { ok: false, error: 'health parse failed: ' + String(e?.message || e), metrics: [], timeline: [] }
  }
}

async function getRegistry() {
  try {
    const j = JSON.parse(await readFile(join(REPO, 'config', 'projects.json'), 'utf8'))
    const reg = Object.entries(j).map(([path, v]) => ({ path, name: v.name || basename(path), status: v.status || 'unknown' }))
    return { registry: reg }
  } catch { return { registry: [] } }
}

async function getConfig() {
  try { return { config: await readFile(join(REPO, 'config', 'twin.config.json'), 'utf8') } } catch { return { config: '{}' } }
}

async function getEngine() {
  const r = await twin('engine', 'status')
  const provider = /^engine:\s*(claude|codex)\b/m.exec(r.stdout)?.[1] || 'claude'
  const fallback = /^fallback:\s*(claude|codex|off)\b/m.exec(r.stdout)?.[1] || 'off'
  const source = /^source:\s*(.+)$/m.exec(r.stdout)?.[1] || 'config/twin.config.json'
  return { ok: r.ok, provider, fallback: fallback === 'off' ? null : fallback, source, error: r.ok ? null : r.stderr.trim() }
}

async function getDoctor() {
  const r = await twin('doctor')
  // strip ANSI, split into "Group:\n  mark text" structure
  const clean = r.stdout.replace(/\x1b\[[0-9;]*m/g, '')
  const groups = []
  let cur = null
  for (const raw of clean.split('\n')) {
    const line = raw.replace(/\s+$/, '')
    if (!line.trim()) continue
    const head = /^([A-Za-z].*?)(?:\s*\(.*\))?$/.exec(line)
    const row = /^\s+([✓!✗xX])\s+(.*)$/.exec(line)
    if (row) {
      const mk = row[1] === '✓' ? 'ok' : (row[1] === '!' ? 'warn' : 'fail')
      if (cur) cur.rows.push({ text: row[2], mark: mk })
    } else if (head && !line.startsWith(' ') && !/^twin @|^Pending/.test(line)) {
      cur = { label: line.trim(), rows: [] }
      groups.push(cur)
    }
  }
  return { groups: groups.filter(g => g.rows.length) }
}

async function search(q) {
  const r = await twin('search', q)
  return { ok: r.ok, output: (r.stdout || r.stderr || '').trim() }
}

// ---------- POST actions ----------
async function readBody(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') } catch { return {} }
}

async function postCapture(b) { const r = await twin('capture', String(b.text || '')); return { ok: r.ok, output: r.stdout.trim() || r.stderr.trim() } }
async function postReminder(b) {
  const a = b.action
  if (a === 'add') return finishRem(await swift(REM, 'add', String(b.title || ''), String(b.due || ''), String(b.list || '')))
  if (a === 'done') return finishRem(await swift(REM, 'done', String(b.match || '')))
  if (a === 'edit') return finishRem(await swift(REM, 'edit', String(b.match || ''), String(b.title || '')))
  if (a === 'delete') return finishRem(await swift(REM, 'delete', String(b.match || '')))
  if (a === 'move') return finishRem(await swift(REM, 'move', String(b.match || ''), String(b.list || '')))
  if (a === 'mklist') return finishRem(await swift(REM, 'mklist', String(b.list || '')))
  if (a === 'renamelist') return finishRem(await swift(REM, 'renamelist', String(b.list || ''), String(b.title || '')))
  if (a === 'dellist') return finishRem(await swift(REM, 'dellist', String(b.list || ''), String(b.target || '')))
  return { ok: false, error: 'unknown reminder action' }
}
function finishRem(r) { return { ok: r.ok, output: r.stdout.trim(), error: r.ok ? null : r.stderr.trim() } }

async function postRegistry(b) {
  // write straight to config/projects.json (twin track/private assume cwd)
  const file = join(REPO, 'config', 'projects.json')
  let j = {}
  try { j = JSON.parse(await readFile(file, 'utf8')) } catch { /* */ }
  j[b.path] = { status: b.status, name: b.name || basename(b.path), updated: b.updated || '' }
  await writeFile(file, JSON.stringify(j, null, 2))
  return { ok: true }
}

async function postEngine(b) {
  if (b.fallback !== undefined) {
    const fallback = String(b.fallback)
    if (!['claude', 'codex', 'off'].includes(fallback)) return { ok: false, error: 'fallback must be claude, codex, or off' }
    const r = await twin('engine', 'fallback', fallback)
    return { ok: r.ok, fallback: fallback === 'off' ? null : fallback, error: r.ok ? null : r.stderr.trim() }
  }
  const provider = String(b.provider || '')
  if (!['claude', 'codex'].includes(provider)) return { ok: false, error: 'provider must be claude or codex' }
  const r = await twin('engine', provider)
  return { ok: r.ok, provider, error: r.ok ? null : r.stderr.trim() }
}

const JOB_TIMEOUT = 300000 // 5 min for heavy headless-claude jobs
async function postAsk(b) { const r = await twin('ask', String(b.q || '')); return { ok: r.ok, answer: (r.stdout || '').trim(), error: r.ok ? null : r.stderr.trim() } }
async function postJob(name) {
  const ok = ['ingest', 'tidy', 'lint', 'research', 'sync', 'agenda', 'scout'].includes(name)
  if (!ok) return { ok: false, error: 'unknown job' }
  const r = await run(TWIN, [name], JOB_TIMEOUT)
  return { ok: r.ok, output: (r.stdout || '').trim(), error: r.ok ? null : (r.stderr || '').trim() }
}

// ---------- dispatcher ----------
export async function handle(req, res) {
  const url = new URL(req.url || '', 'http://localhost')
  const p = url.pathname.replace(/^\/+(api\/)?/, '')
  const q = (k, d) => url.searchParams.get(k) ?? d
  const json = (obj, code = 200) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)) }
  try {
    if (req.method === 'GET') {
      switch (p) {
        case 'status': return json(await getStatus())
        case 'calendar': return json(await getCalendar(parseInt(q('days', '7'), 10)))
        case 'reminders': return json(await getReminders())
        case 'reminders/lists': return json(await getReminderLists())
        case 'captures': return json(await getCaptures())
        case 'activity': return json(await getActivity())
        case 'wiki/tree': return json(await getWikiTree())
        case 'wiki/page': return json(await getWikiPage(q('name', '')))
        case 'profile': return json(await getProfile())
        case 'today': return json(await getToday())
        case 'health': return json(await getHealth())
        case 'registry': return json(await getRegistry())
        case 'config': return json(await getConfig())
        case 'engine': return json(await getEngine())
        case 'doctor': return json(await getDoctor())
        case 'search': return json(await search(q('q', '')))
      }
    } else if (req.method === 'POST') {
      const b = await readBody(req)
      switch (p) {
        case 'capture': return json(await postCapture(b))
        case 'reminder': return json(await postReminder(b))
        case 'priorities': return json(await setPriorities(b.priorities || ['', '', '']))
        case 'registry': return json(await postRegistry(b))
        case 'engine': return json(await postEngine(b))
        case 'ask': return json(await postAsk(b))
        case 'job': return json(await postJob(q('name', '')))
      }
    }
    json({ ok: false, error: 'not found: ' + p }, 404)
  } catch (e) {
    json({ ok: false, error: String(e?.message || e) }, 500)
  }
}
