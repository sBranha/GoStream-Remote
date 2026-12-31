// Finding windows, remembering where they are, and putting them back. No screens here, so the test can use it.
// It has to run on macOS 10.15, so nothing newer than that.
import Cocoa
import ApplicationServices

struct Spot: Codable {
    var name: String          // what the person sees: the window's title when it was saved
    var program: String       // com.apple.TextEdit
    var path: String          // the program's file, to open it again
    var via: String?          // the program that opens this window in a browser, like Slide Remote
    var x, y, w, h: Double
    var full: Bool
    var rect: CGRect { return CGRect(x: x, y: y, width: w, height: h) }
}

final class Win {
    let app: NSRunningApplication?, pid: pid_t, ax: AXUIElement?
    var now: Spot
    init(app: NSRunningApplication?, pid: pid_t, ax: AXUIElement?, now: Spot) { self.app = app; self.pid = pid; self.ax = ax; self.now = now }
    func same(_ o: Win) -> Bool { if let a = ax, let b = o.ax { return CFEqual(a, b) }; return self === o }
}

enum Core {
    static var folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("One Click")
    static var allowed: Bool { return AXIsProcessTrusted() }

    // ---------- asking windows about themselves ----------
    private static func raw(_ e: AXUIElement, _ k: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
    static func text(_ e: AXUIElement, _ k: String) -> String { return (raw(e, k) as? String) ?? "" }
    static func flag(_ e: AXUIElement, _ k: String) -> Bool { return (raw(e, k) as? NSNumber)?.boolValue ?? false }
    @discardableResult static func set(_ e: AXUIElement, _ k: String, _ on: Bool) -> Bool { return AXUIElementSetAttributeValue(e, k as CFString, (on ? kCFBooleanTrue : kCFBooleanFalse) as CFTypeRef) == .success }
    static func whereIs(_ e: AXUIElement) -> CGRect? {
        guard let p = raw(e, kAXPositionAttribute), let s = raw(e, kAXSizeAttribute), CFGetTypeID(p) == AXValueGetTypeID(), CFGetTypeID(s) == AXValueGetTypeID() else { return nil }
        var o = CGPoint.zero, z = CGSize.zero
        guard AXValueGetValue(p as! AXValue, .cgPoint, &o), AXValueGetValue(s as! AXValue, .cgSize, &z) else { return nil }
        return CGRect(origin: o, size: z)
    }
    private static func move(_ e: AXUIElement, _ r: CGRect) -> Bool {
        var o = r.origin, z = r.size
        guard let p = AXValueCreate(.cgPoint, &o), let s = AXValueCreate(.cgSize, &z) else { return false }
        // Moved, sized, moved again: a window can't grow past the screen it's on, and growing can push it
        let a = AXUIElementSetAttributeValue(e, kAXPositionAttribute as CFString, p)
        AXUIElementSetAttributeValue(e, kAXSizeAttribute as CFString, s)
        AXUIElementSetAttributeValue(e, kAXPositionAttribute as CFString, p)
        return a == .success
    }

    private static let browsers: Set<String> = ["com.google.Chrome", "com.apple.Safari", "com.microsoft.edgemac", "org.mozilla.firefox", "com.brave.Browser", "org.chromium.Chromium"]
    /// Slide Remote and the like show their window in Chrome. Opening Chrome wouldn't bring it back; opening that program does.
    static func opener(_ title: String, _ program: String) -> String? {
        guard browsers.contains(program), !title.isEmpty, !title.contains("/") else { return nil }
        for d in ["/Applications", NSHomeDirectory() + "/Applications"] { let p = d + "/" + title + ".app"; if FileManager.default.fileExists(atPath: p) { return p } }
        return nil
    }

    /// The windows a person would say are open.
    static func open() -> [Win] {
        var l = [Win](); let me = ProcessInfo.processInfo.processIdentifier
        for a in NSWorkspace.shared.runningApplications where a.activationPolicy == .regular && a.processIdentifier != me && !a.isTerminated {
            let e = AXUIElementCreateApplication(a.processIdentifier); AXUIElementSetMessagingTimeout(e, 0.6)
            guard let ws = raw(e, kAXWindowsAttribute) as? [AXUIElement] else { continue }
            let program = a.bundleIdentifier ?? a.localizedName ?? ""
            for w in ws {
                AXUIElementSetMessagingTimeout(w, 0.6)
                let kind = text(w, kAXSubroleAttribute); if kind != kAXStandardWindowSubrole && !(kind == kAXDialogSubrole && (ws.count == 1 || flag(w, kAXMinimizedAttribute))) { continue }   // a minimized one calls itself a dialog
                guard let r = whereIs(w), r.width > 40, r.height > 40 else { continue }
                let t = text(w, kAXTitleAttribute).trimmingCharacters(in: .whitespacesAndNewlines), name = t.isEmpty ? (a.localizedName ?? "Window") : t
                l.append(Win(app: a, pid: a.processIdentifier, ax: w, now: Spot(name: name, program: program, path: a.bundleURL?.path ?? "", via: opener(name, program), x: Double(r.minX), y: Double(r.minY), w: Double(r.width), h: Double(r.height), full: flag(w, "AXFullScreen"))))
            }
        }
        return l
    }
    static func minimized(_ w: Win) -> Bool { guard let e = w.ax else { return false }; return flag(e, kAXMinimizedAttribute) || (w.app?.isHidden ?? false) }
    static func alive(_ w: Win) -> Bool { guard let e = w.ax, !(w.app?.isTerminated ?? true) else { return false }; return whereIs(e) != nil }
    static func label(_ s: Spot) -> String {
        let app = s.via == nil ? FileManager.default.displayName(atPath: s.path).replacingOccurrences(of: ".app", with: "") : ""
        return app.isEmpty || s.name.lowercased().contains(app.lowercased()) ? s.name : app + ": " + s.name
    }

    // ---------- which open window is which saved one ----------
    private static let common: Set<String> = ["google", "chrome", "safari", "microsoft", "edge"]
    private static func words(_ t: String) -> Set<String> { return Set(t.lowercased().components(separatedBy: CharacterSet.alphanumerics.inverted).filter { $0.count > 2 && !common.contains($0) }) }
    /// How sure we are that this open window is the saved one. 0 = it isn't.
    static func match(_ s: Spot, _ w: Spot) -> Int {
        if s.program.lowercased() != w.program.lowercased() || s.via != w.via { return 0 }
        let same = s.name.lowercased() == w.name.lowercased(); if s.via != nil && !same { return 0 }
        return 10 + (same ? 50 : 0) + min(30, 10 * words(s.name).intersection(words(w.name)).count) + (s.w == w.w && s.h == w.h ? 1 : 0)
    }
    /// Best matches are taken first, and no window is used twice.
    static func pair(_ spots: [Spot], _ open: [Win]) -> [Int: Win] {
        var all = [(Int, Int, Int)](); for (i, s) in spots.enumerated() { for (j, w) in open.enumerated() { let n = match(s, w.now); if n > 0 { all.append((n, i, j)) } } }
        var d = [Int: Win](), used = Set<Int>()
        for (_, i, j) in all.sorted(by: { $0.0 != $1.0 ? $0.0 > $1.0 : ($0.1, $0.2) < ($1.1, $1.2) }) where d[i] == nil && !used.contains(j) { d[i] = open[j]; used.insert(j) }
        return d
    }

    // ---------- putting one where it goes ----------
    /// The screens, measured from the top left like windows are.
    private static func screens() -> [CGRect] { let top = NSScreen.screens.first?.frame.maxY ?? 0; return NSScreen.screens.map { let v = $0.visibleFrame; return CGRect(x: v.minX, y: top - v.maxY, width: v.width, height: v.height) } }
    /// If the spot isn't on any screen that's plugged in now, bring it onto the main one.
    static func onScreen(_ r: CGRect) -> CGRect {
        let l = screens(); for s in l { let i = s.intersection(r); if !i.isNull && i.width >= min(100, r.width) && i.height >= min(60, r.height) { return r } }
        guard let a = l.first else { return r }; let w = min(r.width, a.width), h = min(r.height, a.height)
        return CGRect(x: a.minX + (a.width - w) / 2, y: a.minY + (a.height - h) / 2, width: w, height: h)
    }
    static func near(_ a: CGRect, _ b: CGRect) -> Bool { return abs(a.minX - b.minX) <= 3 && abs(a.minY - b.minY) <= 3 && abs(a.maxX - b.maxX) <= 3 && abs(a.maxY - b.maxY) <= 3 }
    static func there(_ w: Win, _ s: Spot) -> Bool {
        guard let e = w.ax, !minimized(w) else { return false }; let f = flag(e, "AXFullScreen"); if s.full || f { return s.full == f }
        guard let r = whereIs(e) else { return false }; return near(r, onScreen(s.rect))
    }
    /// Put one window in its spot. False if the program won't allow it.
    @discardableResult static func place(_ w: Win, _ s: Spot) -> Bool {
        guard let e = w.ax else { return false }
        if w.app?.isHidden ?? false { w.app?.unhide() }
        if flag(e, kAXMinimizedAttribute) { set(e, kAXMinimizedAttribute, false) }
        let f = flag(e, "AXFullScreen"); if s.full { return f || set(e, "AXFullScreen", true) }; if f { return set(e, "AXFullScreen", false) }   // it slides out first; the next look puts it in its spot
        return move(e, onScreen(s.rect))
    }
    static func toFront(_ w: Win) { guard let e = w.ax else { return }; AXUIElementPerformAction(e, kAXRaiseAction as CFString); set(AXUIElementCreateApplication(w.pid), kAXFrontmostAttribute, true) }
    static var dragging: Bool { return NSEvent.pressedMouseButtons & 1 != 0 }

    // ---------- opening programs ----------
    static func target(_ s: Spot) -> String? {
        if let v = s.via, FileManager.default.fileExists(atPath: v) { return v }
        if FileManager.default.fileExists(atPath: s.path) { return s.path }
        return NSWorkspace.shared.urlForApplication(withBundleIdentifier: s.program)?.path   // it was moved
    }
    static func launch(_ path: String, behind: Bool = false) { let p = Process(); p.launchPath = "/usr/bin/open"; p.arguments = (behind ? ["-g"] : []) + [path]; p.launch() }

    // ---------- what's saved ----------
    private static func read(_ f: String) -> [Spot] { guard let d = try? Data(contentsOf: folder.appendingPathComponent(f)) else { return [] }; return (try? JSONDecoder().decode([Spot].self, from: d)) ?? [] }
    private static func write(_ f: String, _ l: [Spot]) throws { try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true); try JSONEncoder().encode(l).write(to: folder.appendingPathComponent(f), options: .atomic) }
    static func load() -> [Spot] { return read("layout.json") }
    static func save(_ l: [Spot]) throws { try write("layout.json", l) }
    static func loadExtras() -> [Spot] { return read("extras.json") }
    static func saveExtras(_ l: [Spot]) throws { try write("extras.json", l) }
    /// Lock them in place? Nil until somebody has answered.
    static var locks: Bool? {
        get { guard let t = try? String(contentsOf: folder.appendingPathComponent("lock.txt"), encoding: .utf8) else { return nil }; return t.hasPrefix("yes") }
        set { try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true); try? (newValue == true ? "yes" : "no").write(to: folder.appendingPathComponent("lock.txt"), atomically: true, encoding: .utf8) }
    }
}

/// Opens what isn't open and keeps each window in its spot until it settles. Call step a few times a second.
final class Runner {
    private final class Job { let spot: Spot; var win: Win?; var found = Date(), still = Date(); var done = false, refused = false; init(_ s: Spot) { spot = s } }
    private let jobs: [Job], extras: [Spot], start = Date(); private var opened = false; var patience = 75.0
    init(_ spots: [Spot], _ extras: [Spot]) { jobs = spots.map(Job.init); self.extras = extras }
    /// True when there's nothing left to do.
    func step() -> Bool {
        let now = Date(), open = Core.open(), pairs = Core.pair(jobs.map { $0.spot }, open)
        for (i, j) in jobs.enumerated() where !j.done {
            guard let w = pairs[i] else { j.win = nil; continue }
            // A new window, or the real one after a loading screen
            if j.win == nil || !j.win!.same(w) { j.win = w; j.found = now; j.still = now; if !Core.place(w, j.spot) { j.refused = true; j.done = true }; continue }
            // Some programs move themselves once they finish loading. It counts when it has stayed put a while.
            if !Core.there(w, j.spot) { j.still = now; Core.place(w, j.spot) }
            if now.timeIntervalSince(j.still) > 3 || now.timeIntervalSince(j.found) > 15 { j.done = true }
        }
        if !opened {
            opened = true; var seen = Set<String>()
            for j in jobs where j.win == nil { if let t = Core.target(j.spot), seen.insert(t).inserted { Core.launch(t) } }
            let has = Core.pair(extras, open); for (i, s) in extras.enumerated() where has[i] == nil { if let t = Core.target(s), seen.insert(t).inserted { Core.launch(t, behind: true) } }
        }
        let over = jobs.allSatisfy { $0.done } || now.timeIntervalSince(start) > patience
        if over { for j in jobs.reversed() where !j.spot.full { if let w = j.win { Core.toFront(w) } } }
        return over
    }
    var missing: [String] { return jobs.filter { $0.win == nil }.map { $0.spot.name } }
    var refused: [String] { return jobs.filter { $0.refused }.map { $0.spot.name } }
}

/// The lock. Call step a few times a second: a window that was moved, resized or minimized goes back.
final class Keeper {
    private let spots: [Spot]; private var pairs = [Int: Win](), settled = [Int: (Win, CGRect)](), looked = Date.distantPast
    init(_ s: [Spot]) { spots = s }
    func step() {
        if Core.dragging { return }   // let go first, or it fights the drag
        // Look for new windows now and then, for a program that was closed and opened again
        if Date().timeIntervalSince(looked) > 2 || pairs.values.contains(where: { !Core.alive($0) }) { looked = Date(); pairs = Core.pair(spots, Core.open()) }
        for (i, w) in pairs {
            guard let e = w.ax, let r = Core.whereIs(e), !Core.there(w, spots[i]) else { continue }
            // One that can't be exactly the saved size is left where it ended up, not pushed forever
            if !Core.minimized(w), !Core.flag(e, "AXFullScreen"), let s = settled[i], s.0.same(w), Core.near(s.1, r) { continue }
            Core.place(w, spots[i]); if let n = Core.whereIs(e) { settled[i] = (w, n) }
        }
    }
}
