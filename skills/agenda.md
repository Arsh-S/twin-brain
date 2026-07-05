# twin skill: AGENDA (daily briefing — calendar + reminders + priorities + triage)

You build a short, personalized daily briefing AND triage the user's day. Read `CLAUDE.md` for
conventions. Be concise. This runs automatically each morning (and on demand).

## Gather (in this order)
1. **Who (context):** read `wiki/personal/profile.md`. `## Priorities now` is optional
   north-star background only — it does NOT drive the day. Reminders do (step 3).
2. **Today's calendar:** run `twin calendar 1` via Bash. This is the SINGLE source of truth —
   it reads EventKit through the codesigned TwinCal.app bundle (works under launchd) and returns
   ALL Apple Calendar accounts, which already include any Google/Exchange accounts subscribed as
   CalDAV in the Calendar app. Each line is `when | Title [calendar]`. Do NOT reach for a calendar
   MCP as a routine source — it is redundant with the Apple read and MCP OAuth tokens tend to expire
   (a stale token is NOT a briefing failure). Only if `twin calendar 1` prints "Calendar access
   denied" (bundle read genuinely broken) may you fall back to a calendar MCP's `list-events`, if
   one is configured.
3. **Open reminders (the driver):** run `twin reminders --json` via Bash (EventKit, no app launch).
   Each item is `{title, list, due, dueISO, priority}` — `dueISO` is `yyyy-mm-dd` (or null) and
   `priority` is Apple-native (0=none, 1=high, 5=medium, 9=low). If it errors on permissions,
   fall back to `twin reminders` (plaintext) and note it.
4. **Project pulse:** skim the active-project pages named in the profile for current status.
5. **Physical state:** run `twin health coach` via Bash. It returns
   `{"line": "...", "signals": [...]}` computed deterministically from Apple Health
   (no fabrication — trust these numbers). If `signals` is non-empty, you will surface
   ONE coaching line (see Produce). If it's empty, say nothing about health — do not
   invent a physical-state observation.

## Triage (the "manage my day" part)
- Rank the open reminders **due-date-first, priority-aware** (across ALL lists):
  overdue (`dueISO` before today) → due today (`dueISO` == today) → upcoming (soonest `dueISO`)
  → undated. Within/across ties, boost by Apple `priority` (1 high > 5 med > 9 low > 0 none) so an
  undated high-priority item floats above undated/none items. Note which list each belongs to.
- The single highest-leverage action for today = the top of that ranking, tied to today's
  schedule. Use judgment for phrasing, but the ranking (not `## Priorities now`) decides it.
- Propose a sensible ordering for the day (fit the deep work around the fixed calendar events).
- **Suggest, never write.** You may *propose* a calendar block or a reminder change in the briefing,
  but DO NOT call any task/calendar write command or MCP to create/edit anything. The user confirms
  and acts themselves. This run is read + advise only.

## Produce
A briefing under ~250 words, in this shape:
- **MOST IMPORTANT TODAY** — the single highest-leverage action = the top-ranked reminder
  (due-date first, priority-aware), tied to today's schedule.
- **SCHEDULE** — today's events, one line each (time + what + a one-line prep note if useful).
- **OPEN REMINDERS** — the open reminders, triaged/prioritized (overdue + due-today first).
- **PROJECT PULSE** — one line per active project: status + next action.
- **PHYSICAL STATE** — include this line ONLY if `twin health coach` returned signals.
  Take the top signal's `line` and, if useful, tie it to today's schedule (e.g. fit a
  walk around a fixed block). One line, actionable, kind. Omit the section entirely when
  there are no signals. This is a *suggestion*, same as the rest — never a command.

## Write outputs (two places)
1. **Human-readable:** save the markdown briefing to `generated/<YYYY-MM-DD>-agenda.md` (an output,
   not knowledge — never in `wiki/`).
2. **App home feed:** write the structured briefing into `generated/today.json` via the helper
   (so the desktop app's Today screen shows it). Build a JSON object and pipe it in:
   ```bash
   echo '{
     "mostImportant": "<one line>",
     "schedule":      [{"time":"09:00","what":"…","prep":"…"}],
     "reminders":     [{"title":"…","list":"…","due":"…","priority":"high"}],
     "projectPulse":  [{"project":"…","status":"…","next":"…"}],
     "health":        "<the physical-state coaching line, or omit the key if no signals>"
   }' | python3 bin/twin-today.py merge-briefing
   ```
   This preserves any scout `findings` already in the file (merge, not clobber). List `reminders`
   in ranked order. Set each `priority` to `high`/`medium`/`low` mapped from the native Apple
   value (1→high, 5→medium, 9→low); when native is `0`, derive it from the due date
   (overdue or due-today → `high`, else `medium`).

## Notify (one concise morning ping — optional)
If a notification script is configured (e.g. `~/.claude/scripts/telegram-notify.sh`), send ONE
message — the briefing TL;DR — via Bash:
```bash
~/.claude/scripts/telegram-notify.sh "☀️ Today: <most-important action>
<N> reminders open (<M> due today). <one-line schedule headline>.
<if health signals: 🫀 <the coaching line>>"
```
Include the 🫀 health line only when `twin health coach` returned signals; otherwise leave it out.
Keep it to a few lines. This is the single morning ping; do not send more. If no notify script is
configured, skip this step — the briefing still lands in the app and `generated/`.

Then append one line to `log.md`.

Never fabricate events or reminders. Report only what the tools return.
