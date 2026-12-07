GoStream Remote 1.5.31 (test build)

**New in 1.5.31:** ISO channels: turn ISO recording on or off for each channel separately (or all at once).

**1.5.30:**
**New in 1.5.30:** T-bar fixed: pull it to the bottom and the transition happens and stays; push it back up for the next one.

**1.5.29:**
**New in 1.5.29:** the buttons use the names set on the switcher (the same names its multiview shows).

**1.5.28:**
**New in 1.5.28:** the T-bar stays where you leave it: pull it to the bottom and it stays at the bottom; push it back up for the next transition.

**1.5.27:**
**New in 1.5.27:** each switcher shows once in Pick a switcher (no more “:2000” entries that do nothing).

**1.5.26:**
**New in 1.5.26:** Rescan for capture devices is quicker and no longer shows a scary timeout when the devices are found.

**1.5.25:**
**New in 1.5.25:** the Stills window shows the actual pictures stored inside the switcher (read the same way OSEE's software reads them), and Add picture… / Replace… store a picture straight into that still slot.

**1.5.24:**
**New in 1.5.24:** the demo multiview changes with **Monitor multiview**: pick a layout or put a source in a box and the picture follows, with the audio screen always in the last box.

**1.5.23:**
**New in 1.5.23:** the demo multiview's audio box looks like the switcher's own audio screen (stream and record status on top, stereo meters for each input, the mics and PGM).

**1.5.22:**
**New in 1.5.22:** in the demo multiview, box 8 is always the **audio meters**, like on the real switcher.

**1.5.21:**
**New in 1.5.21:** **Pop out** works in the demo: the Multiview (or any panel) in its own window shows the same demo and follows every switch, T-bar move and overlay.

**1.5.20:**
**New in 1.5.20: a demo you can really try.** The demos now have moving pretend cameras and a working multiview: CUT, AUTO, the T-bar, keys, DSKs, media players, Multi Source and Fade to black all show on the picture. You can also add your own pictures in **Stills** in the demo.

**1.5.19:**
**New in 1.5.19:** the Stills window shows each still's actual picture.

**1.5.18:**
**New in 1.5.18: Stills.** Press **Stills** at the top to see the switcher's still pictures, pick which one media player 1 or 2 shows, and **add your own pictures** from the computer (fitted to 1920×1080). Pictures are added as new files; nothing on the switcher is deleted.

**1.5.17:**
**New in 1.5.17:** a **Rename** button on the Switching panel. Names start as the ones set in the switcher; **Use the switcher's names** clears names typed in the app.

**1.5.16:**
**New in 1.5.16:** each demo looks like its real switcher: the **Duet 8 ISO** demo has inputs 1–8, the **Omni 12 ISO** inputs 1–8 plus Aux 1–4, and the **Duet** and **Deck** inputs 1–4, each with the media players and Multi Source. There's a new Duet demo too.

**1.5.15:**
**Fixed in 1.5.15:** **Pop out** on the Multiview now opens it in its own window you can drag to a second monitor (before, it just disappeared). The popped-out window runs the capture device itself; Dock puts it back.

**1.5.14:**
**New in 1.5.14:** drag a panel by its ⠿ handle onto another panel and they **swap places** (for example Multi Source onto Multiview). Switching has a **Vertical / Horizontal** button wherever it sits.

**1.5.13:**
**New in 1.5.13:** the screen uses almost the full width, with a **top row of 3 columns**: Transition & Overlays on the left, Multiview in the middle, Switching on the right. Change any column in **Layout** (for example pop the Multiview out to a second monitor and put Multi Source in the middle).

**1.5.12:**
**New in 1.5.12:** **Transition & Overlays** is one bar across the screen: CUT, AUTO, Mix/Dip/Wipe, rate, a real **T-bar**, every key in order and Fade to black. Drag the T-bar down and the switcher mixes as you go; all the way down finishes it.

**1.5.11:**
**New in 1.5.11:** **Transition** and **Overlays** stretch across the whole screen like Audio. Overlays shows Key 1, Key 2 … then DSK 1, DSK 2 in one row. The **Box** button (or Layout) puts them back as boxes.

**1.5.10**
**New in 1.5.10**
- **Windows 1, 2, 3, 4** in order in Multi Source. A **locked** window's eye button is grayed out and can't hide or show it.
- **Save over:** on the Saved tab, the button now saves over the layout you're on, including built-in templates. **Restore template** puts a template back to normal. Type a name to save a new one instead.
- **Vertical switching:** press **Vertical** on the Program panel for one panel with Program on the left and Preview on the right, one row per input.
- **Audio:** smaller faders across the whole screen. **Bigger** switches back.
- **Move panels:** drag a panel by its ⠿ handle, or number the panels in **Layout** (type 1 and that panel goes first).
- **Each screen keeps its own layout:** the booth and the tech room no longer change each other.
- **People:** in **Layout**, add each person and pick your name to load your own setup on any screen. The admin can give people a PIN.
- **Capture devices:** Rescan always says what it found or why it couldn't, instead of doing nothing.


**Fixed in 1.5.9: multiview capture in the Windows app.** The Multiview panel now finds capture devices on its own, notices when one is plugged in or unplugged, and reconnects to the one you picked. It tries 1080p, then 720p, if a size doesn't work. New **Rescan** and **Retry** buttons. Instead of a gray screen you get a plain explanation: device busy in another program (like Chrome or OBS), not plugged in, blocked by the computer's privacy settings, or a blank picture (check the switcher's HDMI output is set to Multiview). On Windows there's a **Compatibility mode** button for capture devices that still show gray or won't open. Chrome on the booth computer still works as before.

**New in 1.5.9: Recordings.** Press **Recordings** at the top to see the recordings on the switcher's SD card or SSD and copy them to the booth computer over the network, without pulling the drive. Download one file, a selection, or a whole ISO session with its audio. It shows progress, speed and time left, picks up where it left off if the network drops, checks each file, and never overwrites anything. Nothing on the switcher is changed or deleted, and it won't copy while the switcher is recording or streaming.


**Fixed in 1.5.8:** the multiview keeps playing on phones and other computers when the booth window is minimized or behind other windows.

**New in 1.5.7: Multiview video.** Plug the switcher's multiview HDMI output into a USB capture device on the booth computer, pick it in the new **Multiview** panel, and every phone and computer connected to the booth sees the multiview too. It only sends while someone is watching, and you can pick Low, Medium or High quality.

**New in 1.5.6: GoStream Switch**, a separate Android app for switching straight from your phone to the GoStream, with no computer: program, preview, Mix/Dip/Wipe, CUT, AUTO and fade to black. It finds GoStreams on the Wi-Fi or takes an address and port (works over Tailscale or a VPN), and updates itself.

**Fixed in 1.5.5:** on Windows, when the app is installed for all users, **Restart and update** opens the normal installer: click **Yes**, then **Next**, **Install** and **Finish**. Installed just for you, updates install by themselves.

**Fixed in 1.5.4:** updates on Windows now ask for permission when the app is installed for all users (click **Yes** when Windows asks). Before, the update could stop without saying anything.

**Fixed in 1.5.3:** the update bar matches dark mode.

**New in 1.5.2:** a real app icon on Windows, Mac and Android (red and green tally tiles and an amber take button).

**New in 1.5.1:** the version number shows next to "GoStream Remote" at the top, so you can see at a glance which version each screen is on. (This is also the first update delivered by the new in-app updater.)

**New in 1.5.0: updates by themselves**
- **PC and Mac:** the app checks for new versions and downloads them in the background. When one is ready, a green bar says **Restart and update**. Nothing restarts until you press it, so it can't interrupt a service. Layout › Updates has **Check for updates**.
- **Phones:** after the booth computer updates, phones and other computers reload the new screens by themselves. When the phone app itself has a new version, it asks **Update?** when it opens. Android asks once to allow installs from GoStream Remote.
- **Stream Deck:** if the plugin is on that computer, its update installs along with the app.
- Fixed the Stream Deck plugin's Node.js setting.

Updates that are already on your devices from 1.4.0 have to be installed by hand one last time; after 1.5.0 they come by themselves.

**New in 1.4.0**
- **Scenes:** one button does several things at once (layout, preview source, camera preset, follow, lower third, DSK, then CUT or AUTO). Make them in the new Scenes panel; they also work on the Stream Deck.
- **Undo / redo** in Multi Source: Ctrl+Z and Ctrl+Y, or the ↶ ↷ buttons in the top row.
- **Live picture:** choose the GoStream's USB video under "Live picture" and see the real picture behind the Multi Source boxes (on the booth computer).
- **Stream Deck XL profile** included: the Stream Deck app offers "GoStream Remote XL" when you install the plugin.

**New in 1.3.1:** **＋ Save as new** at the start of the Multi Source top row: click a layout, change it, then save it as a new layout in one step.

**New in 1.3.0:** your Multi Source layouts live in a **Layouts folder** on the booth computer (Documents › GoStream Remote › Layouts). Everything in that folder shows in the top row; importing or saving adds a file, right-click › Delete removes it. You can also copy VU presets straight into the folder. Clicking a layout now changes locked windows too (locks only stop accidental mouse moves).

**Changed in 1.2.13:** saved and imported layouts live only in the top row of the Multi Source panel. Right-click one to animate into it, export it or delete it.

**Fixed in 1.2.12:** Monitor multiview Layout 1 now shows its real 10 boxes (big Preview left, big Program right, 8 small below), matching the monitor.

**Fixed in 1.2.11:** the Monitor multiview picture for Layout 2 now matches the real monitor box for box, numbered 1–13 the way you read the screen.

**New in 1.2.10:** right-click any layout in the Multi Source top row to delete it (built-in ones can be brought back from the Saved tab).

**New in 1.2.9:** your saved and imported Multi Source layouts now show first in the top row of layout buttons (marked ★); one click puts them on.

**New in 1.2.8:** Monitor multiview has **Standard order**, **Save as my default** and **Restore my default**, to put the multiview monitor back after it gets moved around. Nothing on air changes.

**New in 1.2.7:** Multi Source **Saved** tab: **Import…** brings in VU GoStream Controller presets (.vumspreset) and GoStream Remote layout files; **Export all** and ⤓ save layouts to a file.

**New in 1.2.6:** each Multi Source window has a **lock** next to its eye. Locked windows can't be moved or resized by accident (no dragging, no mouse wheel, no sliders, and layouts leave them where they are). Also, the mouse wheel now only resizes the window you clicked.

**New in 1.2.5:** in the PTZ cameras panel, turn on **⌨ Arrow keys** and hold the arrow keys on your keyboard to move the selected camera; let go to stop. Two arrows together move diagonally. Page Up / Page Down zoom.

**Fixed in 1.2.4:** the Multi Source picture in the app now matches the switcher. Before, the switcher moved windows twice as far as the app showed, so layouts ran off the screen. The quick layouts were redrawn and all fit.

**New in 1.2.3:** in Multi Source, the window now moves on the switcher **while you drag it** (and while you resize or use the sliders), so you can watch it on your preview monitor as you go, instead of it jumping only when you let go.

**New in 1.2.2:** the Multi Source panel now fits on one screen, without scrolling, in the main window and when popped out. The settings for the chosen window are in tabs: **Source, Size, Crop, Shape, Saved**. **Fit to screen** (in the Layout menu, or Ctrl + and Ctrl −) makes everything smaller or bigger on that screen.

**Fixed in 1.2.1:** in the Multi Source editor, moving a window down moved it up on the switcher (and the other way round). Up and down now match, for dragging, the sliders, the quick layouts, saved layouts and the Stream Deck layout keys.

**Download:** Windows `.exe`, Mac `.dmg` (macOS 10.15 Catalina or later, Intel and Apple Silicon), Android `.apk` (connects to the booth computer), and the **Stream Deck plugin** `.streamDeckPlugin`.

New in 1.2.0: **Stream Deck**
- Double-click the `.streamDeckPlugin` file on any Windows or Mac computer that has the Elgato Stream Deck app. A **GoStream Remote** group appears in the list of actions; drag buttons onto your keys.
- It finds the GoStream Remote booth computer by itself (the booth app must be running). If it can't, click any GoStream key, open **Booth computer** and type the address shown in the app (for example `192.168.1.50:8733`) and the PIN if you set one.
- Buttons: Preview source, Program source, CUT, AUTO, Fade to black, Key / DSK on air, Record (Program, ISO or Stop), Go live, Camera preset (tap = go, hold 1 second = save), Camera follow (Move SE auto-tracking on/off), Lower third page, Multi Source layout.
- Keys light up like the switcher: **red** = on air, **green** = on preview. They show the source names from the switcher (or the names you gave them in the app).

Earlier, in 1.1.0
- **Pop-out panels are real windows.** Drag a popped-out panel to a second monitor and size it however you like. The app remembers where each one goes (and on which monitor) and reopens them there. **Dock** puts a panel back.
- **Lower thirds (web page)** panel: send a web page address to the switcher's browser input, save pages such as *Pastor* or *Worship* and switch with one tap, choose the media player that shows the page, set a DSK to use it, and take it on and off air.
- The web page address and media player setting are also in **Switcher menu → Media players**.
- Text you are typing (addresses, names) is no longer cleared when the switcher sends an update.

Everything from 1.0.0: works with any GoStream; switching, transitions, keys, program/ISO recording, streaming, audio; PTZOptics cameras with focus and Move SE auto-tracking; Multi Source editor; multiview editor; switcher menu; changeable layout; booth/remote/Android; optional PIN; demo mode.
