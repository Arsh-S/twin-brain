#!/usr/bin/env bash
# Focused integration tests for the persistent Claude/Codex engine selector.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'command -v trash >/dev/null 2>&1 && trash "$TMP" || true' EXIT

mkdir -p "$TMP"/{config,wiki,skills,raw-sources/inbox,raw-sources/chats,raw-sources/processed,bin}
printf '{"engine":{"active":"claude","fallback":"codex"}}\n' > "$TMP/config/twin.config.json"
printf '{}\n' > "$TMP/config/projects.json"
touch "$TMP/log.md" "$TMP/skills/ask.md" "$TMP/skills/tidy.md"
printf '%s\n' '#!/usr/bin/env bash' 'printf '\''claude %s\n'\'' "$*" >> "$ENGINE_LOG"' '[ -z "${FAIL_CLAUDE:-}" ] || exit 1' > "$TMP/bin/claude"
printf '%s\n' '#!/usr/bin/env bash' 'printf '\''codex %s\n'\'' "$*" >> "$ENGINE_LOG"' > "$TMP/bin/codex"
chmod +x "$TMP/bin/claude" "$TMP/bin/codex"

run() { TWIN_DIR="$TMP" ENGINE_LOG="$TMP/engine.log" CLAUDE_BIN="$TMP/bin/claude" CODEX_BIN="$TMP/bin/codex" "$ROOT/bin/twin" "$@"; }

[ "$(run engine status | head -1)" = "engine: claude" ]
TWIN_CODEX_ASK_MODEL=gpt-5.4 run engine codex >/dev/null
TWIN_CODEX_ASK_MODEL=gpt-5.4 run ask 'test codex prompt'
grep -q -- 'codex exec --sandbox workspace-write -c approval_policy="never" --model gpt-5.4' "$TMP/engine.log"
run engine auto >/dev/null
TWIN_ASK_MODEL=sonnet run ask 'test claude prompt'
grep -q -- 'claude -p' "$TMP/engine.log"
grep -q -- '--permission-mode bypassPermissions' "$TMP/engine.log"
grep -q -- '--allowedTools Read,Glob,Grep --model sonnet --strict-mcp-config --tools Read,Glob,Grep' "$TMP/engine.log"
FAIL_CLAUDE=1 run ask 'test automatic fallback'
grep -q -- 'codex exec --sandbox workspace-write -c approval_policy="never"' "$TMP/engine.log"
run engine fallback off | grep -qx 'fallback: codex -> off'
echo 'twin engine tests passed'
