// twin calendar via EventKit (no Calendar.app launch).
// Usage:
//   swift twin-cal.swift [spanDays=1]                          read events in range
//   swift twin-cal.swift list [spanDays=1]                     read events in range
//   swift twin-cal.swift calendars                             list writable calendars
//   swift twin-cal.swift add "title" "start" ["end"] ["Calendar"] ["notes"]
//        start/end accept: "yyyy-MM-dd HH:mm", "yyyy-MM-dd" (all-day), "MMMM d, yyyy h:mm a"
//        no end -> +1h for timed events, same day for all-day. default Calendar -> "Personal".
import EventKit
import Foundation

let store = EKEventStore()
let sema = DispatchSemaphore(value: 0)
var granted = false
if #available(macOS 14.0, *) {
    store.requestFullAccessToEvents { ok, _ in granted = ok; sema.signal() }
} else {
    store.requestAccess(to: .event) { ok, _ in granted = ok; sema.signal() }
}
sema.wait()
guard granted else {
    FileHandle.standardError.write("twin: Calendar access denied (System Settings > Privacy > Calendars)\n".data(using: .utf8)!)
    exit(1)
}

let args = CommandLine.arguments
let first = args.count > 1 ? args[1] : ""
let known = ["add", "calendars", "list", "edit", "delete", "rm"]
let action = known.contains(first) ? first : "list"

// parse a date string; returns (date, isDateOnly)
func parseDate(_ s: String) -> (Date, Bool)? {
    let dateOnly = ["yyyy-MM-dd"]
    let timed = ["yyyy-MM-dd HH:mm", "yyyy-MM-dd h:mm a", "MMMM d, yyyy h:mm a", "MMM d, yyyy h:mm a"]
    for fmt in timed {
        let df = DateFormatter(); df.dateFormat = fmt
        if let d = df.date(from: s) { return (d, false) }
    }
    for fmt in dateOnly {
        let df = DateFormatter(); df.dateFormat = fmt
        if let d = df.date(from: s) { return (d, true) }
    }
    return nil
}

// normalize a calendar name for matching: trim + collapse inner whitespace + lowercase.
func norm(_ s: String) -> String {
    s.trimmingCharacters(in: .whitespacesAndNewlines)
     .replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
     .lowercased()
}

func getOrCreateCalendar(_ name: String) -> EKCalendar {
    let writable = store.calendars(for: .event).filter { $0.allowsContentModifications }
    if let c = writable.first(where: { norm($0.title) == norm(name) }) { return c }  // reuse regardless of casing/spacing
    // create it in a sensible source (prefer the default calendar's source, else local/calDAV)
    let c = EKCalendar(for: .event, eventStore: store)
    c.title = name.trimmingCharacters(in: .whitespacesAndNewlines)
    let src = store.defaultCalendarForNewEvents?.source
        ?? store.sources.first(where: { $0.sourceType == .calDAV })
        ?? store.sources.first(where: { $0.sourceType == .local })
        ?? store.sources.first
    guard let source = src else {
        FileHandle.standardError.write("no calendar source available\n".data(using: .utf8)!); exit(1)
    }
    c.source = source
    do { try store.saveCalendar(c, commit: true) }
    catch {
        FileHandle.standardError.write("could not create calendar \"\(name)\": \(error.localizedDescription)\n".data(using: .utf8)!)
        exit(1)
    }
    return c
}

// find events whose title contains `q` (case-insensitive), optionally scoped to a calendar by title.
// searches a +/- 1 year window. exits if a named scope calendar doesn't exist.
func findEvents(_ q: String, scope: String) -> [EKEvent] {
    let calApi = Calendar.current
    let now = Date()
    let lo = calApi.date(byAdding: .day, value: -365, to: now)!
    let hi = calApi.date(byAdding: .day, value: 365, to: now)!
    var cals: [EKCalendar]? = nil
    if !scope.isEmpty {
        let m = store.calendars(for: .event).filter { norm($0.title) == norm(scope) }
        if m.isEmpty {
            FileHandle.standardError.write("no calendar named \"\(scope)\"\n".data(using:.utf8)!); exit(1)
        }
        cals = m
    }
    let pred = store.predicateForEvents(withStart: lo, end: hi, calendars: cals)
    let needle = q.lowercased()
    return store.events(matching: pred)
        .filter { ($0.title ?? "").lowercased().contains(needle) }
        .sorted { $0.startDate < $1.startDate }
}

func describe(_ e: EKEvent) -> String {
    let df = DateFormatter(); df.dateFormat = e.isAllDay ? "EEE MMM d" : "EEE MMM d HH:mm"
    return "\(e.title ?? "(untitled)") (\(df.string(from: e.startDate))) [\(e.calendar.title)]"
}

switch action {
case "calendars":
    for c in store.calendars(for: .event) where c.allowsContentModifications {
        print(c.title)
    }

case "add":
    guard args.count > 2, !args[2].isEmpty else {
        FileHandle.standardError.write("usage: add \"title\" \"start\" [\"end\"] [\"Calendar\"] [\"notes\"]\n".data(using:.utf8)!); exit(1)
    }
    let title = args[2]
    guard args.count > 3, !args[3].isEmpty, let (startDate, startDateOnly) = parseDate(args[3]) else {
        FileHandle.standardError.write("could not parse start date: \"\(args.count > 3 ? args[3] : "")\"\n".data(using:.utf8)!); exit(1)
    }
    var endDate: Date
    var allDay = startDateOnly
    if args.count > 4, !args[4].isEmpty {
        guard let (ed, edOnly) = parseDate(args[4]) else {
            FileHandle.standardError.write("could not parse end date: \"\(args[4])\"\n".data(using:.utf8)!); exit(1)
        }
        endDate = ed
        allDay = startDateOnly && edOnly
    } else {
        endDate = allDay ? startDate : startDate.addingTimeInterval(3600)
    }
    let calName = (args.count > 5 && !args[5].isEmpty) ? args[5] : "Personal"
    let cal = getOrCreateCalendar(calName)

    let ev = EKEvent(eventStore: store)
    ev.title = title
    ev.startDate = startDate
    ev.endDate = endDate
    ev.isAllDay = allDay
    if args.count > 6, !args[6].isEmpty { ev.notes = args[6] }
    ev.calendar = cal
    do {
        try store.save(ev, span: .thisEvent, commit: true)
        let df = DateFormatter(); df.dateFormat = allDay ? "EEE MMM d" : "EEE MMM d HH:mm"
        print("added: \(title)  (\(df.string(from: startDate)))  [\(cal.title)]")
    } catch {
        FileHandle.standardError.write("could not save event: \(error.localizedDescription)\n".data(using:.utf8)!); exit(1)
    }

case "edit":
    // edit "match" "scopeCal" "newTitle" "newStart" "newEnd" "newNotes"  (empty = unchanged)
    guard args.count > 2, !args[2].isEmpty else {
        FileHandle.standardError.write("usage: edit \"match\" [scopeCal] [newTitle] [newStart] [newEnd] [newNotes]\n".data(using:.utf8)!); exit(1)
    }
    let scope = args.count > 3 ? args[3] : ""
    let matches = findEvents(args[2], scope: scope)
    guard let ev = matches.first else {
        FileHandle.standardError.write("no event matching \"\(args[2])\"\(scope.isEmpty ? "" : " in \"\(scope)\"")\n".data(using:.utf8)!); exit(1)
    }
    if matches.count > 1 {
        FileHandle.standardError.write("note: \(matches.count) matched, editing first: \(describe(ev))\n".data(using:.utf8)!)
    }
    if args.count > 4, !args[4].isEmpty { ev.title = args[4] }
    if args.count > 5, !args[5].isEmpty {
        guard let (d, dOnly) = parseDate(args[5]) else {
            FileHandle.standardError.write("could not parse start: \"\(args[5])\"\n".data(using:.utf8)!); exit(1)
        }
        ev.startDate = d; ev.isAllDay = dOnly
        if ev.endDate < ev.startDate { ev.endDate = dOnly ? d : d.addingTimeInterval(3600) }
    }
    if args.count > 6, !args[6].isEmpty {
        guard let (d, _) = parseDate(args[6]) else {
            FileHandle.standardError.write("could not parse end: \"\(args[6])\"\n".data(using:.utf8)!); exit(1)
        }
        ev.endDate = d
    }
    if args.count > 7, !args[7].isEmpty { ev.notes = args[7] }
    do { try store.save(ev, span: .thisEvent, commit: true); print("edited: \(describe(ev))") }
    catch { FileHandle.standardError.write("could not save: \(error.localizedDescription)\n".data(using:.utf8)!); exit(1) }

case "delete", "rm":
    // delete "match" [scopeCal]
    guard args.count > 2, !args[2].isEmpty else {
        FileHandle.standardError.write("usage: delete \"match\" [scopeCal]\n".data(using:.utf8)!); exit(1)
    }
    let scope = args.count > 3 ? args[3] : ""
    let matches = findEvents(args[2], scope: scope)
    guard let ev = matches.first else {
        FileHandle.standardError.write("no event matching \"\(args[2])\"\(scope.isEmpty ? "" : " in \"\(scope)\"")\n".data(using:.utf8)!); exit(1)
    }
    if matches.count > 1 {
        FileHandle.standardError.write("note: \(matches.count) matched, deleting first: \(describe(ev))\n".data(using:.utf8)!)
    }
    let desc = describe(ev)
    do { try store.remove(ev, span: .thisEvent, commit: true); print("deleted: \(desc)") }
    catch { FileHandle.standardError.write("could not delete: \(error.localizedDescription)\n".data(using:.utf8)!); exit(1) }

default: // "list"
    let spanArg = (first == "list" && args.count > 2) ? args[2] : (action == "list" && first != "list" ? first : "1")
    let span = Int(spanArg) ?? 1
    let cal = Calendar.current
    let start = cal.startOfDay(for: Date())
    let end = cal.date(byAdding: .day, value: max(1, span), to: start)!
    let pred = store.predicateForEvents(withStart: start, end: end, calendars: nil)
    let events = store.events(matching: pred).sorted { $0.startDate < $1.startDate }
    let df = DateFormatter(); df.dateFormat = "EEE MMM d HH:mm"
    for e in events {
        let when = e.isAllDay ? "all-day    " : df.string(from: e.startDate)
        print("\(when)  |  \(e.title ?? "(untitled)")  [\(e.calendar.title)]")
    }
    if events.isEmpty { print("(no events in range)") }
}
