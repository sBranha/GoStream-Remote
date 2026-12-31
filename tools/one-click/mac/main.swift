import Cocoa
let app = NSApplication.shared, boss = Main()
app.setActivationPolicy(.accessory); app.delegate = boss; app.run()
