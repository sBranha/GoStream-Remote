// Slide Remote's own window on a Mac. The other program in here ("Slide Remote") does the work and keeps running for the
// iPads; this one starts it if it isn't on yet and shows its page. No browser. It has to run on macOS 10.15.
import Cocoa
import WebKit

let port = CommandLine.arguments.compactMap { $0.hasPrefix("--port=") ? Int($0.dropFirst(7)) : nil }.first ?? 8755
let myVersion = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
let home = URL(string: "http://localhost:\(port)/")!

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var win: NSWindow!, web: WKWebView!, starting = false, up = false, awake: NSObjectProtocol?

    func applicationDidFinishLaunching(_ n: Notification) {
        menus()
        let c = WKWebViewConfiguration(); c.userContentController.add(self, name: "app")
        web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1180, height: 780), configuration: c); web.navigationDelegate = self; web.uiDelegate = self
        web.setValue(false, forKey: "drawsBackground")   // no white flash while it loads
        let s = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")   // keep up with the slides behind another window too
        if web.responds(to: s) { typealias F = @convention(c) (AnyObject, Selector, Bool) -> Void; unsafeBitCast(web.method(for: s), to: F.self)(web, s, false) }
        win = NSWindow(contentRect: web.frame, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        win.title = "Slide Remote"; win.contentView = web; win.delegate = self; win.isReleasedWhenClosed = false; win.minSize = NSSize(width: 320, height: 300)
        win.backgroundColor = NSColor(red: 0.059, green: 0.071, blue: 0.086, alpha: 1); win.appearance = NSAppearance(named: .darkAqua); win.collectionBehavior = [.fullScreenPrimary]; win.tabbingMode = .disallowed
        win.center(); win.setFrameAutosaveName("main"); win.makeKeyAndOrderFront(nil); win.makeFirstResponder(web); NSApp.activate(ignoringOtherApps: true)
        awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleDisplaySleepDisabled], reason: "Running slides")
        start()
    }

    // ---------- the part that does the work ----------
    func answers(_ f: @escaping (Bool) -> Void) {
        var r = URLRequest(url: URL(string: "http://127.0.0.1:\(port)/who")!, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 2); r.httpShouldHandleCookies = false
        URLSession.shared.dataTask(with: r) { d, _, _ in let ok = d.map { String(decoding: $0, as: UTF8.self).hasPrefix("slide-remote") } ?? false; DispatchQueue.main.async { f(ok) } }.resume()
    }
    func start() {
        if starting { return }; starting = true
        DispatchQueue.global().async {
            let p = Process(); p.executableURL = Bundle.main.executableURL!.deletingLastPathComponent().appendingPathComponent("Slide Remote"); p.arguments = ["--port=\(port)"]
            var e = ProcessInfo.processInfo.environment; e["SLIDE_REMOTE_QUIET"] = "1"; p.environment = e   // it says so itself if it can't start
            var fine = false; do { try p.run(); p.waitUntilExit(); fine = p.terminationStatus == 0 } catch {}
            DispatchQueue.main.async { self.starting = false; if fine { self.web.load(URLRequest(url: home, cachePolicy: .reloadIgnoringLocalCacheData)) } else { NSApp.terminate(nil) } }
        }
    }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { up = true; tellFull() }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { if (e as NSError).code == NSURLErrorCancelled { return }; DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.start() } }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { start() }

    // ---------- the window ----------
    func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { return true }   // the iPads keep working
    func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows v: Bool) -> Bool {
        // a newer one was put in its place while this window was open: hand over to it
        if let d = NSDictionary(contentsOf: Bundle.main.bundleURL.appendingPathComponent("Contents/Info.plist")), let v = d["CFBundleShortVersionString"] as? String, v != myVersion {
            let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh"); p.arguments = ["-c", "sleep 1; /usr/bin/open \"$0\"", Bundle.main.bundlePath]; if (try? p.run()) != nil { NSApp.terminate(nil); return false }
        }
        if win.isMiniaturized { win.deminiaturize(nil) }; win.makeKeyAndOrderFront(nil)
        answers { if !$0 { self.start() } }; return true   // it was stopped in Settings, and now somebody wants it again
    }
    func windowDidEnterFullScreen(_ n: Notification) { tellFull() }
    func windowDidExitFullScreen(_ n: Notification) { tellFull() }
    func tellFull() { web.evaluateJavaScript("window.srFull && srFull(\(win.styleMask.contains(.fullScreen)))", completionHandler: nil) }

    // ---------- what the page asks for ----------
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == "localhost", let b = m.body as? [String: Any] else { return }
        if b["full"] != nil { win.toggleFullScreen(nil) }
        if let t = b["save"] as? String {
            let p = NSSavePanel(); p.nameFieldStringValue = "Slide-Remote-setup.json"; p.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
            p.beginSheetModal(for: win) { r in
                guard r == .OK, let u = p.url else { return }
                do { try Data(t.utf8).write(to: u, options: .atomic) } catch { let a = NSAlert(); a.messageText = "It couldn’t save that"; a.informativeText = error.localizedDescription; a.beginSheetModal(for: self.win) }
            }
        }
    }
    func webView(_ w: WKWebView, runOpenPanelWith o: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping ([URL]?) -> Void) {
        let p = NSOpenPanel(); p.allowsMultipleSelection = false; p.canChooseDirectories = false; p.beginSheetModal(for: win) { done($0 == .OK ? p.urls : nil) }
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? { outside(a.request.url); return nil }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler done: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url, a.targetFrame != nil else { return done(.allow) }   // a new window goes to the one above
        if u.host == home.host && u.port == home.port || u.scheme == "about" || u.scheme == "blob" { return done(.allow) }; done(.cancel); outside(u)
    }
    func outside(_ u: URL?) { if let u = u, u.scheme == "https" { NSWorkspace.shared.open(u) } }

    func menus() {
        let bar = NSMenu()
        func menu(_ t: String, _ l: [(String, Selector?, String, NSEvent.ModifierFlags)]) -> NSMenu {
            let m = NSMenu(title: t); for (n, s, k, f) in l { if n == "-" { m.addItem(.separator()) } else { let i = NSMenuItem(title: n, action: s, keyEquivalent: k); i.keyEquivalentModifierMask = f; m.addItem(i) } }
            let i = NSMenuItem(title: t, action: nil, keyEquivalent: ""); i.submenu = m; bar.addItem(i); return m
        }
        let c = NSEvent.ModifierFlags.command
        _ = menu("Slide Remote", [("Hide Slide Remote", #selector(NSApplication.hide(_:)), "h", c), ("-", nil, "", c), ("Quit Slide Remote", #selector(NSApplication.terminate(_:)), "q", c)])
        _ = menu("Edit", [("Undo", Selector(("undo:")), "z", c), ("Redo", Selector(("redo:")), "z", [.command, .shift]), ("-", nil, "", c), ("Cut", #selector(NSText.cut(_:)), "x", c), ("Copy", #selector(NSText.copy(_:)), "c", c), ("Paste", #selector(NSText.paste(_:)), "v", c), ("Select All", #selector(NSText.selectAll(_:)), "a", c)])
        NSApp.windowsMenu = menu("Window", [("Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]), ("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m", c), ("Close", #selector(NSWindow.performClose(_:)), "w", c)])
        NSApp.mainMenu = bar
    }
}
let app = NSApplication.shared, me = App(); app.delegate = me; app.setActivationPolicy(.regular); app.run()
