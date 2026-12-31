// Uses the finished app the way a person would, through the same doors a screen reader uses. test <port> <Slide Remote.app>
import Cocoa
import ApplicationServices
let port = CommandLine.arguments[1], bundle = CommandLine.arguments[2]; var bad = 0
func ok(_ n: String, _ v: Bool, _ x: Any = "") { if !v { bad += 1 }; print((v ? "PASS " : "FAIL ") + n + (v ? "" : " -> \(x)")); fflush(stdout) }
func rest(_ s: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: s)) }
func until(_ s: Double, _ f: () -> Bool) -> Bool { let e = Date(timeIntervalSinceNow: s); while Date() < e { if f() { return true }; rest(0.2) }; return f() }
func raw(_ e: AXUIElement, _ k: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
func text(_ e: AXUIElement, _ k: String) -> String { return raw(e, k) as? String ?? "" }
func kids(_ e: AXUIElement) -> [AXUIElement] { return raw(e, "AXChildren") as? [AXUIElement] ?? [] }
func said(_ e: AXUIElement) -> String { return [text(e, "AXTitle"), text(e, "AXDescription"), text(e, "AXValue")].first { !$0.isEmpty } ?? "" }
func all(_ e: AXUIElement, _ d: Int = 0) -> [AXUIElement] { return d > 40 ? [] : [e] + kids(e).flatMap { all($0, d + 1) } }
func sh(_ c: String) -> String { let p = Process(), o = Pipe(); p.launchPath = "/bin/sh"; p.arguments = ["-c", c]; p.standardOutput = o; p.launch(); let d = o.fileHandleForReading.readDataToEndOfFile(); p.waitUntilExit(); return String(decoding: d, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines) }
var app: NSRunningApplication? { return NSWorkspace.shared.runningApplications.first { $0.bundleIdentifier == "com.techboothapps.slideremote" && $0.activationPolicy == .regular } }
var win: AXUIElement? { guard let a = app else { return nil }; return (raw(AXUIElementCreateApplication(a.processIdentifier), "AXWindows") as? [AXUIElement])?.first { text($0, "AXTitle") == "Slide Remote" } }
var isFull: Bool? { return win.flatMap { raw($0, "AXFullScreen") as? Bool } }   // the window is gone for a moment on its way in and out
func tree() -> [AXUIElement] { return win.map { all($0) } ?? [] }
func button(_ t: String) -> AXUIElement? { return tree().first { text($0, "AXRole") == "AXButton" && said($0).hasPrefix(t) } }
@discardableResult func press(_ t: String) -> Bool { guard until(8, { button(t) != nil }), let b = button(t) else { return false }; return AXUIElementPerformAction(b, "AXPress" as CFString) == .success }
func sees(_ t: String, _ s: Double = 10) -> Bool { return until(s) { tree().contains { said($0).contains(t) } } }
func dump() -> String { return tree().map { text($0, "AXRole") + ":" + said($0) }.filter { !$0.hasSuffix(":") }.suffix(14).joined(separator: " | ") }
print("allowed", AXIsProcessTrusted())
ok("opens its own window", until(30) { win != nil }, NSWorkspace.shared.runningApplications.map { $0.localizedName ?? "" }); if win == nil { exit(1) }
ok("with its own icon in the Dock", app?.localizedName == "Slide Remote", app?.localizedName ?? "")
ok("shows the service", sees("slide 1", 20), dump())
ok("no browser", sh("pgrep -x 'Google Chrome' || pgrep -x Safari").isEmpty)
let one = tree().first { text($0, "AXRole") == "AXButton" && said($0).contains("First line of") }; ok("tap a slide", one != nil && AXUIElementPerformAction(one!, "AXPress" as CFString) == .success); ok("and it goes up", sees("On the screen"), dump())
var o = CGPoint(x: 140, y: 80), z = CGSize(width: 860, height: 600); AXUIElementSetAttributeValue(win!, "AXPosition" as CFString, AXValueCreate(.cgPoint, &o)!); AXUIElementSetAttributeValue(win!, "AXSize" as CFString, AXValueCreate(.cgSize, &z)!); rest(1)
var z2 = CGSize.zero; AXValueGetValue(raw(win!, "AXSize") as! AXValue, .cgSize, &z2); ok("goes where it’s put", z2 == z, z2)
_ = sh("screencapture -x /tmp/sr-window.png")
ok("Full screen", press("Full screen") && until(8) { isFull == true } && sees("Exit full screen"), dump()); rest(2); press("Exit full screen"); ok("and back", until(8) { isFull == false }); rest(1.5)
// Settings, and a setup file out and back in
press("Settings"); if until(8, { tree().contains { text($0, "AXSubrole") == "AXSecureTextField" } }) { let f = tree().first { text($0, "AXSubrole") == "AXSecureTextField" }!; AXUIElementSetAttributeValue(f, "AXValue" as CFString, "4321" as CFString); press("OK") }
ok("Settings opens", sees("Setup file"), dump()); _ = sh("rm -f ~/Downloads/Slide-Remote-setup.json"); press("Save my setup")
func sheet(_ b: String) -> AXUIElement? { return tree().first { text($0, "AXRole") == "AXSheet" }.flatMap { all($0).first { text($0, "AXRole") == "AXButton" && text($0, "AXTitle") == b } } }
let hasSheet = until(12) { sheet("Save") != nil }; ok("asks where to save the setup", hasSheet, dump()); if hasSheet { AXUIElementPerformAction(sheet("Save")!, "AXPress" as CFString); ok("and saves it", until(8) { sh("cat ~/Downloads/Slide-Remote-setup.json 2>/dev/null").contains("slide-remote") }) }
rest(1); press("Load a setup file"); let hasOpen = until(12) { sheet("Open") != nil }; ok("lets you pick a setup file", hasOpen, dump()); if hasOpen, let c = sheet("Cancel") { AXUIElementPerformAction(c, "AXPress" as CFString) }
rest(1); press("Done"); rest(0.5); _ = sh("open '\(bundle)'"); rest(2); ok("clicked again: still just the one", NSWorkspace.shared.runningApplications.filter { $0.bundleIdentifier == "com.techboothapps.slideremote" && $0.activationPolicy == .regular }.count == 1)
_ = until(8) { win != nil }; AXUIElementPerformAction(raw(win!, "AXCloseButton") as! AXUIElement, "AXPress" as CFString); ok("closing the window closes it", until(8) { app == nil }); rest(1); ok("and the iPads keep working", sh("curl -s http://127.0.0.1:\(port)/who") == "slide-remote")
print(bad == 0 ? "all good" : "\(bad) failed"); exit(bad == 0 ? 0 : 1)
