// One Click for Mac: one icon opens a set of programs and puts each window where it goes.
// Built by Steven Branham, techboothapps.com
import Cocoa

let bg = NSColor(srgbRed: 15/255, green: 18/255, blue: 22/255, alpha: 1), card = NSColor(srgbRed: 32/255, green: 38/255, blue: 47/255, alpha: 1), ink = NSColor(srgbRed: 240/255, green: 243/255, blue: 247/255, alpha: 1), dim = NSColor(srgbRed: 168/255, green: 178/255, blue: 191/255, alpha: 1), blue = NSColor(srgbRed: 37/255, green: 99/255, blue: 235/255, alpha: 1)

final class Big: NSButton {
    private let act: () -> Void
    init(_ t: String, _ c: NSColor, _ size: CGFloat, _ h: CGFloat, _ f: @escaping () -> Void) {
        act = f; super.init(frame: .zero); isBordered = false; wantsLayer = true; layer?.backgroundColor = c.cgColor; layer?.cornerRadius = 10; layer?.borderWidth = 1; layer?.borderColor = NSColor(white: 1, alpha: 0.12).cgColor
        attributedTitle = NSAttributedString(string: t, attributes: [.foregroundColor: ink, .font: NSFont.boldSystemFont(ofSize: size)]); target = self; action = #selector(go)
        translatesAutoresizingMaskIntoConstraints = false; heightAnchor.constraint(equalToConstant: h).isActive = true; setAccessibilityLabel(t)
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func go() { act() }
}
final class Flipped: NSView { override var isFlipped: Bool { return true } }

final class Main: NSObject, NSApplicationDelegate, NSWindowDelegate {
    var win: NSWindow!, stack: NSStackView!, item: NSStatusItem!, timer: Timer?, run: Runner?, keep: Keeper?, ticks = [NSButton](), shown = [Win](), extras = false, waiting = false, busy = false
    let say = NSTextField(wrappingLabelWithString: ""), unlockItem = NSMenuItem(title: "Unlock so I can move them", action: #selector(flip), keyEquivalent: "")

    func applicationDidFinishLaunching(_ n: Notification) {
        if let id = Bundle.main.bundleIdentifier, let other = NSRunningApplication.runningApplications(withBundleIdentifier: id).first(where: { $0.processIdentifier != ProcessInfo.processInfo.processIdentifier }) { other.activate(options: []); DistributedNotificationCenter.default().postNotificationName(Main.goNow, object: nil, userInfo: nil, deliverImmediately: true); exit(0) }
        DistributedNotificationCenter.default().addObserver(self, selector: #selector(again), name: Main.goNow, object: nil)
        win = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 440, height: 400), styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
        win.title = "One Click"; win.isReleasedWhenClosed = false; win.backgroundColor = bg; win.appearance = NSAppearance(named: .darkAqua); win.delegate = self
        stack = NSStackView(); stack.orientation = .vertical; stack.alignment = .leading; stack.spacing = 10; stack.edgeInsets = NSEdgeInsets(top: 18, left: 18, bottom: 14, right: 18); stack.translatesAutoresizingMaskIntoConstraints = false
        let v = NSView(); v.addSubview(stack); win.contentView = v
        NSLayoutConstraint.activate([stack.topAnchor.constraint(equalTo: v.topAnchor), stack.bottomAnchor.constraint(equalTo: v.bottomAnchor), stack.leadingAnchor.constraint(equalTo: v.leadingAnchor), stack.trailingAnchor.constraint(equalTo: v.trailingAnchor), stack.widthAnchor.constraint(equalToConstant: 440)])
        say.textColor = dim; say.font = NSFont.systemFont(ofSize: 13); say.isSelectable = false
        bar(); timer = Timer.scheduledTimer(timeInterval: 0.3, target: self, selector: #selector(tick), userInfo: nil, repeats: true); RunLoop.main.add(timer!, forMode: .common)
        let ask = NSEvent.modifierFlags.contains(.option) || CommandLine.arguments.contains("--window")
        if !Core.allowed { permission() } else if ask || Core.load().isEmpty { home(""); front() } else if Core.locks == nil { askLock(); front() } else { go() }
    }
    static let goNow = Notification.Name("com.techboothapps.oneclick.go")
    // The icon was clicked again: open everything again
    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows v: Bool) -> Bool { again(); return false }
    /// A newer One Click was put in place of this one while it was running: close, and let that one open.
    func handOver() -> Bool {
        guard let d = NSDictionary(contentsOf: Bundle.main.bundleURL.appendingPathComponent("Contents/Info.plist")), let now = d["CFBundleShortVersionString"] as? String, let mine = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String, now != mine else { return false }
        let p = Process(); p.launchPath = "/bin/sh"; p.arguments = ["-c", "sleep 1; /usr/bin/open \"$0\"", Bundle.main.bundlePath]; p.launch(); NSApp.terminate(nil); return true
    }
    @objc func again() { if handOver() { return }; if !Core.allowed { permission() } else if win.isVisible || Core.load().isEmpty { if !win.isVisible { home("") }; front() } else { go() } }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { return false }
    func front() { NSApp.activate(ignoringOtherApps: true); if !win.isVisible { win.center() }; win.makeKeyAndOrderFront(nil) }

    // ---------- the little icon at the top of the screen ----------
    func bar() {
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        let i = NSImage(size: NSSize(width: 18, height: 18), flipped: true) { _ in NSColor.black.setFill(); for r in [NSRect(x: 2, y: 3, width: 6.5, height: 12), NSRect(x: 10, y: 3, width: 6, height: 5.3), NSRect(x: 10, y: 9.7, width: 6, height: 5.3)] { NSBezierPath(roundedRect: r, xRadius: 1.4, yRadius: 1.4).fill() }; return true }
        i.isTemplate = true; item.button?.image = i; item.button?.toolTip = "One Click"; item.button?.setAccessibilityLabel("One Click")
        let m = NSMenu(); m.addItem(NSMenuItem(title: "Open everything", action: #selector(menuGo), keyEquivalent: "")); m.addItem(unlockItem); m.addItem(NSMenuItem(title: "Change what it opens", action: #selector(menuHome), keyEquivalent: "")); m.addItem(.separator()); m.addItem(NSMenuItem(title: "Turn it off", action: #selector(menuQuit), keyEquivalent: ""))
        for x in m.items { x.target = self }; m.autoenablesItems = false; item.menu = m; refresh()
    }
    func refresh() { unlockItem.title = keep == nil ? "Lock them in place" : "Unlock so I can move them"; unlockItem.isEnabled = !Core.load().isEmpty }
    @objc func menuGo() { again() }
    @objc func menuHome() { if !Core.allowed { permission() } else { home(""); front() } }
    @objc func menuQuit() { NSApp.terminate(nil) }
    @objc func flip() { if keep != nil { unlock() } else { Core.locks = true; lock() }; if win.isVisible { home("") } }

    // ---------- what's on the window ----------
    func show(_ l: [NSView]) {
        stack.arrangedSubviews.forEach { stack.removeArrangedSubview($0); $0.removeFromSuperview() }
        let by = NSButton(title: "Built by Steven Branham  ·  techboothapps.com", target: self, action: #selector(site)); by.isBordered = false; by.attributedTitle = NSAttributedString(string: by.title, attributes: [.foregroundColor: dim, .font: NSFont.systemFont(ofSize: 11)])
        for v in l + [by] { stack.addArrangedSubview(v); v.widthAnchor.constraint(equalToConstant: 404).isActive = true }
        win.contentView?.layoutSubtreeIfNeeded(); let h = stack.fittingSize.height, old = win.frame, f = win.frameRect(forContentRect: NSRect(x: 0, y: 0, width: 440, height: h)); win.setFrame(NSRect(x: old.minX, y: old.maxY - f.height, width: f.width, height: f.height), display: true)
    }
    @objc func site() { NSWorkspace.shared.open(URL(string: "https://techboothapps.com")!) }
    func words(_ t: String, _ size: CGFloat = 15) -> NSTextField { let f = NSTextField(wrappingLabelWithString: t); f.textColor = ink; f.font = NSFont.systemFont(ofSize: size); f.isSelectable = false; f.preferredMaxLayoutWidth = 404; return f }
    func tell(_ t: String) { say.stringValue = t; say.preferredMaxLayoutWidth = 404 }
    func short(_ t: String) -> String { return t.count > 34 ? String(t.prefix(33)).trimmingCharacters(in: .whitespaces) + "…" : t }
    func names(_ l: [Spot]) -> String { return l.map { short(Core.label($0)) }.joined(separator: ", ") }

    func permission() {
        waiting = true
        let moved = Bundle.main.bundlePath.contains("/AppTranslocation/") || Bundle.main.bundlePath.hasPrefix("/Volumes/")
        if moved { show([words("Drag One Click into Applications first, then open it from there.", 17)]); front(); return }
        show([words("One Click needs your OK to move windows.", 17), words("1. Press the button below.\n2. Click the lock if there is one, and type your password.\n3. Tick One Click, or switch it on."), Big("Open the setting", blue, 16, 64) { [weak self] in
            AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary); NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")!); self?.tell("Waiting for you to switch it on. This goes on by itself.") }, say]); tell("Already on and it still asks? Take One Click off that list with the minus button, then open it again."); front()
    }
    func home(_ t: String) {
        let l = Core.load(); refresh(); tell(t)
        if l.isEmpty { show([words("Open your programs and put each window where you want it. Then press Save this layout."), Big("Save this layout", blue, 16, 72) { [weak self] in self?.choose() }, say]); return }
        show([words("Saved: " + names(l)), Big("Open everything", blue, 20, 80) { [weak self] in self?.go() }, Big("Save this layout again", card, 14, 50) { [weak self] in self?.choose() }, Big("Other programs to open", card, 13, 44) { [weak self] in self?.chooseExtras() }, Big(keep == nil ? "Lock them in place" : "Unlock so I can move them", card, 13, 44) { [weak self] in self?.flip() }, say])
    }
    func list(_ l: [(String, Bool)]) -> NSView {
        ticks = l.map { let b = NSButton(checkboxWithTitle: "", target: nil, action: nil); b.attributedTitle = NSAttributedString(string: " " + $0.0, attributes: [.foregroundColor: ink, .font: NSFont.systemFont(ofSize: 14)]); b.state = $0.1 ? .on : .off; b.lineBreakMode = .byTruncatingTail; b.setAccessibilityLabel($0.0); return b }
        let d = Flipped(frame: NSRect(x: 0, y: 0, width: 400, height: CGFloat(l.count) * 30 + 12)); for (i, b) in ticks.enumerated() { b.frame = NSRect(x: 12, y: 8 + CGFloat(i) * 30, width: 372, height: 26); d.addSubview(b) }
        let s = NSScrollView(); s.documentView = d; s.hasVerticalScroller = l.count > 7; s.drawsBackground = true; s.backgroundColor = card; s.translatesAutoresizingMaskIntoConstraints = false; s.heightAnchor.constraint(equalToConstant: min(CGFloat(max(l.count, 1)) * 30 + 14, 224)).isActive = true; s.wantsLayer = true; s.layer?.cornerRadius = 8; return s
    }
    func choose(_ t: String = "") {
        extras = false; let open = Core.open().filter { !Core.minimized($0) }, was = Core.pair(Core.load(), open); shown = open; tell(t)
        let cancel = Big("Cancel", card, 13, 42) { [weak self] in self?.home("") }
        if shown.isEmpty { show([words("Nothing is open. Open your programs first, and don’t minimize them."), Big("Look again", blue, 15, 54) { [weak self] in self?.choose() }, cancel, say]); return }
        show([words("Tick the ones to remember, just as they are now."), list(shown.map { w in (Core.label(w.now), was.values.contains { $0.same(w) }) }), Big("Save the ones I ticked", blue, 15, 54) { [weak self] in self?.keepThem() }, cancel, say])
    }
    func chooseExtras() {
        extras = true; let all = Core.open(), spots = Core.pair(Core.load(), all), saved = Core.loadExtras(), open = all.filter { w in !spots.values.contains { $0.same(w) } && Core.target(w.now) != nil }, was = Core.pair(saved, open)
        // Ones saved before that aren't open right now stay on the list too
        shown = open + saved.enumerated().filter { was[$0.offset] == nil }.map { Win(app: nil, pid: 0, ax: nil, now: $0.element) }; tell(shown.isEmpty ? "" : "Not on the list? Open it, then come back here.")
        let cancel = Big("Cancel", card, 13, 42) { [weak self] in self?.home("") }
        if shown.isEmpty { show([words("Open the other program first, then come back here to tick it."), cancel, say]); return }
        show([words("Tick the other programs to open. They don’t get a spot and aren’t locked."), list(shown.map { w in (Core.label(w.now), w.ax == nil || was.values.contains { $0.same(w) }) }), Big("Save the ones I ticked", blue, 15, 54) { [weak self] in self?.keepThem() }, cancel, say])
    }
    func keepThem() {
        let picked = ticks.enumerated().filter { $0.element.state == .on }.map { shown[$0.offset] }
        do {
            if extras { let l = picked.map { $0.now }; try Core.saveExtras(l); home(l.isEmpty ? "Saved. No other programs will open." : "Saved. It also opens " + names(l) + "."); return }
            if picked.isEmpty { tell("Tick at least one."); return }
            // Look again, in case something was moved while this list was up
            let l = Core.open().filter { w in picked.contains { $0.same(w) } && !Core.minimized(w) }.map { $0.now }; if l.count < picked.count { choose("One of those was closed or minimized. Tick them again."); return }
            try Core.save(l); let x = Core.loadExtras(), dup = Core.pair(x, l.map { Win(app: nil, pid: 0, ax: nil, now: $0) }); if !dup.isEmpty { try Core.saveExtras(x.enumerated().filter { dup[$0.offset] == nil }.map { $0.element }) }
            if Core.locks == true { lock() }; if Core.locks == nil { askLock() } else { home("Saved.") }
        } catch { tell("It couldn’t save: " + error.localizedDescription) }
    }
    func askLock() { tell(""); show([words("Do you want to lock them in place?", 18), words("If somebody moves one, it goes right back. Other programs still work like always."), Big("Yes, lock them", blue, 16, 64) { [weak self] in self?.answer(true) }, Big("No, let them move", card, 15, 54) { [weak self] in self?.answer(false) }]) }
    func answer(_ y: Bool) { Core.locks = y; if y { lock() } else { unlock() }; home("You’re all set. Drag One Click from Applications to the Dock. One click on it opens everything. This window won’t come up unless you ask for it, from the little icon at the top of the screen.") }

    // ---------- doing it ----------
    func lock() { keep = Keeper(Core.load()); refresh() }
    func unlock() { keep = nil; Core.locks = false; refresh() }
    func go() { if run != nil { return }; let l = Core.load(); if l.isEmpty { home(""); front(); return }; keep = nil; win.orderOut(nil); run = Runner(l, Core.loadExtras()); item.button?.appearsDisabled = true }
    @objc func tick() {
        if busy { return }; busy = true; defer { busy = false }
        if waiting { if Core.allowed { waiting = false; if Core.load().isEmpty { home("Thanks, that’s on now."); front() } else { go() } }; return }
        if let r = run {
            if !r.step() { return }; run = nil; item.button?.appearsDisabled = false; if Core.locks == true { lock() }; refresh()
            var t = [String](); if !r.missing.isEmpty { t.append("Didn’t come up: " + r.missing.map(short).joined(separator: ", ") + ".") }; if !r.refused.isEmpty { t.append("Wouldn’t move: " + r.refused.map(short).joined(separator: ", ") + ".") }
            if !t.isEmpty { home(t.joined(separator: " ")); front() }; return
        }
        keep?.step()
    }
}
