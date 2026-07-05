#!/bin/bash
# Build TwinCal.app — the codesigned calendar reader twin uses for TCC-correct reads.
#
#   bin/build-twin-cal.sh            build + trigger the one-time Calendar permission prompt
#   bin/build-twin-cal.sh --no-prompt  build only, don't trigger the prompt
#
# WHY A BUNDLE: EventKit gates calendar access behind TCC. A bare `swift twin-cal.swift`
# attributes the request to the launchd/terminal parent process, which is silently denied
# under launchd (so the daily briefing sees no calendar). A codesigned .app bundle whose
# Info.plist declares NSCalendarsFullAccessUsageDescription holds its OWN TCC grant; the
# CLI (`twin calendar`) and webapp launch it via `open` (LaunchServices), so the read runs
# under the bundle's grant instead. The app writes JSON to an outFile because stdout isn't
# captured through `open`. See bin/twin `cal_read_json` and app/server/twin-api.mjs `getCalendar`.
#
# NOTE: the ad-hoc signature's cdhash is tied to the compiled binary. If you edit
# twin-cal-json.swift and rebuild, the grant resets and you must approve the prompt again.
set -euo pipefail

HERE="$(cd -P "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="$HERE/twin-cal-json.swift"
APP="$HERE/TwinCal.app"
BIN="$APP/Contents/MacOS/twin-cal-json"

[ "$(uname)" = "Darwin" ] || { echo "TwinCal.app only builds on macOS"; exit 1; }

echo "▸ compiling twin-cal-json.swift…"
mkdir -p "$APP/Contents/MacOS"
# No -target: builds for the host arch so this works on both Apple Silicon and Intel.
swiftc -O -framework EventKit -framework Foundation -o "$BIN" "$SRC"

echo "▸ writing Info.plist…"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key><string>twin-cal-json</string>
  <key>CFBundleIdentifier</key><string>com.twin.caljson</string>
  <key>CFBundleName</key><string>TwinCal</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <!-- Agent app: no Dock icon, no app-switcher entry. -->
  <key>LSUIElement</key><true/>
  <key>NSCalendarsFullAccessUsageDescription</key>
  <string>twin reads your calendar events to show your schedule in the twin app and daily briefing.</string>
  <key>NSCalendarsUsageDescription</key>
  <string>twin reads your calendar events to show your schedule in the twin app and daily briefing.</string>
</dict>
</plist>
PLIST

echo "▸ ad-hoc signing…"
codesign --force --sign - --timestamp=none "$APP" >/dev/null 2>&1 || \
  codesign --force --sign - "$APP"

if [[ "${1:-}" == "--no-prompt" ]]; then
  echo "✓ built $APP (permission prompt not triggered)"; exit 0
fi

echo "▸ triggering the one-time Calendar permission prompt…"
# The first launch pops the macOS Calendar-access dialog. Approve it once; the grant then
# sticks to this bundle's cdhash for every future `twin calendar` / webapp read.
OUT="$(mktemp -t twin-cal)"
open "$APP" --args 1 "$OUT" 2>/dev/null || true
sleep 1
rm -f "$OUT"

echo "✓ TwinCal built and signed. If a Calendar permission dialog appeared, click Allow."
echo "  Verify with: twin doctor   (look for 'Calendar access granted (via TwinCal.app)')"
