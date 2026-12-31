// Real windows on a real Mac. Built with Core.swift. "wait" checks what the finished program did.
import Cocoa
var bad = 0; func ok(_ n: String, _ v: Bool, _ x: Any = "") { if !v { bad += 1 }; print((v ? "PASS " : "FAIL ") + n + (v ? "" : " -> \(x)")); fflush(stdout) }
func rest(_ s: Double) { RunLoop.main.run(until: Date().addingTimeInterval(s)) }
func until(_ s: Double, _ f: () -> Bool) -> Bool { let e = Date().addingTimeInterval(s); while Date() < e { if f() { return true }; rest(0.3) }; return false }
func sh(_ c: String) { let p = Process(); p.launchPath = "/bin/sh"; p.arguments = ["-c", c]; p.launch(); p.waitUntilExit() }
func find(_ t: String) -> Win? { return Core.open().first { $0.now.name.lowercased().contains(t.lowercased()) } }
func get(_ t: String) -> Win { var w: Win?; _ = until(15) { w = find(t); return w != nil }; if w == nil { print("FAIL can’t see \(t):", Core.open().map { $0.now.name }); exit(1) }; return w! }
func at(_ w: Win?) -> CGRect { return w.flatMap { $0.ax }.flatMap { Core.whereIs($0) } ?? .null }
func put(_ w: Win, _ r: CGRect) { var s = w.now; s.x = Double(r.minX); s.y = Double(r.minY); s.w = Double(r.width); s.h = Double(r.height); s.full = false; Core.place(w, s) }
let args = CommandLine.arguments; print("allowed:", Core.allowed, "screens:", NSScreen.screens.map { $0.frame })
Core.folder = URL(fileURLWithPath: args.count > 2 ? args[2] : NSTemporaryDirectory() + "oneclick-test")
let A = CGRect(x: 20, y: 60, width: 420, height: 300), B = CGRect(x: 460, y: 60, width: 380, height: 260), C = CGRect(x: 40, y: 400, width: 500, height: 300)
if args[1] == "core" {
    ok("allowed to move windows", Core.allowed); if !Core.allowed { exit(1) }
    sh("printf one > /tmp/Alpha.txt; printf two > /tmp/Bravo.txt; open -a TextEdit /tmp/Alpha.txt /tmp/Bravo.txt; open -a Preview; open -a Calculator"); ok("sees the windows", until(40) { find("Alpha") != nil && find("Bravo") != nil && find("Calculator") != nil }, Core.open().map { $0.now.name })
    put(get("Alpha"), A); put(get("Bravo"), B); rest(1); ok("moves and sizes one", Core.near(at(find("Alpha")), A), at(find("Alpha"))); ok("and another from the same program", Core.near(at(find("Bravo")), B), at(find("Bravo")))
    var l = Core.open().filter { $0.now.name.contains("Alpha") || $0.now.name.contains("Bravo") }.map { $0.now }; try! Core.save(l); ok("saves and reads back", Core.load().count == 2 && Core.load()[0].name == l[0].name)
    put(get("Alpha"), C); put(get("Bravo"), A); let k = Keeper(l); _ = until(6) { k.step(); return Core.near(at(find("Alpha")), A) && Core.near(at(find("Bravo")), B) }; ok("the lock puts them back, each in its own", Core.near(at(find("Alpha")), A) && Core.near(at(find("Bravo")), B), [at(find("Alpha")), at(find("Bravo"))])
    Core.set(get("Alpha").ax!, kAXMinimizedAttribute, true); rest(1.5); ok("minimized", Core.minimized(get("Alpha"))); ok("the lock brings it back up", until(8) { k.step(); return find("Alpha").map { !Core.minimized($0) } ?? false })
    let c = get("Calculator"), before = at(c); put(c, C); rest(0.5); for _ in 0..<8 { k.step(); rest(0.2) }; ok("other programs are left alone", at(find("Calculator")).minX == C.minX, [before, at(find("Calculator"))])
    var far = l[0]; far.x = 9000; far.y = 9000; ok("a screen that’s gone: comes to this one", NSScreen.screens[0].frame.contains(CGPoint(x: Core.onScreen(far.rect).midX, y: Core.onScreen(far.rect).midY)), Core.onScreen(far.rect))
    // the calculator can't be resized: it goes to its spot and isn't pushed forever
    var cs = get("Calculator").now; cs.x = 600; cs.y = 380; cs.w += 90; let k2 = Keeper([cs]); for _ in 0..<10 { k2.step(); rest(0.2) }; ok("one that can’t be that size still goes to its spot", abs(at(find("Calculator")).minX - 600) <= 3, at(find("Calculator")))
    // Slide Remote and the like: a window in Chrome that another program opens
    l = [Spot(name: "Slide Remote", program: "com.google.Chrome", path: "/Applications/Google Chrome.app", via: "/Applications/Slide Remote.app", x: 0, y: 0, w: 1, h: 1, full: false)]; var other = l[0]; other.name = "News - Google Chrome"; other.via = nil; ok("a plain Chrome window isn’t taken for Slide Remote", Core.match(l[0], other) == 0 && Core.match(other, l[0]) == 0 && Core.match(l[0], l[0]) > 0)
    sh("pkill -x TextEdit; pkill -x Calculator; pkill -x Preview")
} else if args[1] == "seed" {   // a saved layout with nothing open, for the finished program
    sh("open -a TextEdit /tmp/Alpha.txt; open -a Calculator"); _ = until(40) { find("Alpha") != nil && find("Calculator") != nil }; put(get("Alpha"), A); put(get("Calculator"), C); rest(1)
    try! Core.save(Core.open().filter { $0.now.name.contains("Alpha") || $0.now.program == "com.apple.calculator" }.map { $0.now }); Core.locks = true; ok("two saved", Core.load().count == 2, Core.load().map { $0.name }); sh("pkill -x TextEdit; pkill -x Calculator"); rest(2)
} else if args[1] == "slide" {   // the real Slide Remote, which shows its window in Chrome
    func all() -> [String] { return Core.open().map { "\($0.now.program) | \($0.now.name) | via \($0.now.via ?? "-") | \(at($0))" } }
    sh("open '/Applications/Slide Remote.app'"); _ = until(40) { Core.open().contains { $0.now.program.contains("hrome") } }; rest(5); print("WINDOWS", all())
    let w = Core.open().first { $0.now.via != nil }; ok("knows Slide Remote’s window", w != nil, all()); if w == nil { exit(1) }
    put(w!, CGRect(x: 120, y: 90, width: 700, height: 520)); rest(1.5); print("PUT", all()); let l = [Core.open().first { $0.now.via != nil }!.now]; try! Core.save(l); Core.locks = true
    sh("osascript -e 'tell application \"Google Chrome\" to quit'"); rest(4); print("CLOSED", all()); ok("its window is closed", !Core.open().contains { $0.now.via != nil })
    let r = Runner(l, []); _ = until(80) { r.step() }; rest(1); print("AFTER", all(), "missing", r.missing, "refused", r.refused); let n = Core.pair(l, Core.open())[0]; ok("opens Slide Remote and puts it in its spot", n != nil && Core.near(at(n), l[0].rect), [at(n), l[0].rect])
    if let n = n { put(n, CGRect(x: 300, y: 200, width: 600, height: 480)); rest(0.5); let k = Keeper(l); _ = until(8) { k.step(); return Core.near(at(Core.pair(l, Core.open())[0]), l[0].rect) }; ok("and the lock holds it there", Core.near(at(Core.pair(l, Core.open())[0]), l[0].rect), all()) }
    // only the window closed, with Chrome and Slide Remote both still going
    sh("osascript -e 'tell application \"Google Chrome\" to close every window'"); rest(3); let r2 = Runner(l, []); _ = until(80) { r2.step() }; ok("just the window closed: comes back too", Core.near(at(Core.pair(l, Core.open())[0]), l[0].rect), all())
} else {   // the finished program was just opened
    let l = Core.load(), t = l.first { $0.program == "com.apple.TextEdit" }!, c = l.first { $0.program == "com.apple.calculator" }!
    ok("opens both programs and puts them in their spots", until(60) { let p = Core.pair(l, Core.open()); return p.count == 2 && l.indices.allSatisfy { abs(at(p[$0]).minX - CGFloat(l[$0].x)) <= 3 && abs(at(p[$0]).minY - CGFloat(l[$0].y)) <= 3 } }, Core.open().map { "\($0.now.name) \(at($0))" })
    rest(6); let o = NSWorkspace.shared.runningApplications.first { $0.bundleIdentifier == "com.techboothapps.oneclick" }; ok("it keeps running", o != nil); ok("its own window doesn’t pop up", (CGWindowListCopyWindowInfo(.optionOnScreenOnly, kCGNullWindowID) as! [[String: Any]]).filter { ($0["kCGWindowOwnerPID"] as? Int32) == o?.processIdentifier && ($0["kCGWindowLayer"] as? Int) == 0 }.isEmpty)
    func T() -> Win? { return Core.pair([t], Core.open())[0] }; put(T()!, CGRect(x: 300, y: 300, width: 300, height: 200)); ok("locked: one that’s moved goes back", until(8) { abs(at(T()).minX - CGFloat(t.x)) <= 3 && abs(at(T()).width - CGFloat(t.w)) <= 3 }, at(T()))
    sh("pkill -x Calculator"); rest(2); sh("open -a 'One Click'"); ok("clicked again: opens the one that was closed", until(40) { Core.pair([c], Core.open())[0].map { abs(at($0).minX - CGFloat(c.x)) <= 3 } ?? false })
}
print(bad == 0 ? "all good" : "\(bad) failed"); exit(bad == 0 ? 0 : 1)
