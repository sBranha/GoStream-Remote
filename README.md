# GoStream Remote

Version 1.1.0

Control any **OSEE GoStream** switcher (Deck, Duet, Duet 8 ISO, Omni 12 ISO) and **PTZOptics** cameras from a Windows or Mac computer, and from an Android phone, with a layout you can change.

- **Booth computer** (the *host*): talks to the GoStream and the cameras over the network, and shares control with everything else.
- **Other computers** (*remotes*) and **Android phones** control the switcher through the booth computer. Any phone or tablet can also open the control screen in a web browser.

## Download

Go to **[Releases](../../releases/latest)** and download:

- Windows: `GoStream-Remote-Setup-<version>.exe`
- Mac: `GoStream-Remote-<version>.dmg` (Intel and Apple Silicon, macOS 10.15 Catalina or later)
- Android phone/tablet: `GoStream-Remote-Android-<version>.apk` (connects to the booth computer)

The installers are not signed with a paid developer certificate, so the first launch shows a warning:

- **Windows**: "Windows protected your PC". Click **More info**, then **Run anyway**.
- **Mac**: open the .dmg, drag the app to Applications, then **right-click the app → Open → Open**.
  If macOS says the app "is damaged", open Terminal and run:
  `xattr -cr "/Applications/GoStream Remote.app"`
- **Android**: allow installs from your browser or Files app when asked, then tap **Install**. Until a signing key is added to the repository, uninstall the old version before installing an update.

## Setup

### 1. Booth computer

1. Plug the computer and the GoStream into the same network (wired is best).
2. Install and open GoStream Remote, choose **"This is the booth computer"**, give it a name (e.g. *Tech Booth*) and, optionally, a PIN. Leave **Start automatically** ticked.
3. Allow the network prompt (Windows Firewall: **Allow** with **Private networks** ticked; Mac: **Allow**).
4. The app searches for GoStream switchers. Click **Connect** on yours. If it isn't listed, type its IP address (on the switcher: Settings → Network). Next time it reconnects by itself.
5. Turn off sleep in the computer's power settings; while the app runs it also keeps the computer awake.

### 2. Other computers

Install, choose **"Control the switcher from another room"**, then click the booth computer in the list (or type the address shown on the booth computer under **Switchers**).

### 3. Android phone

Install the .apk, join the **same Wi-Fi** as the booth computer, open **GoStream Remote** and tap the booth computer. It reconnects by itself next time; the back button returns to the list.

**Any other phone or tablet:** open a browser and go to the booth computer's address, for example `http://192.168.1.50:8733`.

## What it does

| Area | |
|---|---|
| Switching | Program and Preview rows with your own source names, CUT, AUTO, Mix/Dip/Wipe with rate, T-bar, Fade to black |
| Overlays | Upstream keys and DSKs on air |
| Lower thirds (web page) | Send a web page address to the switcher's built-in browser input, save pages (e.g. *Pastor*, *Worship*) and switch with one tap, pick which media player shows it, set a DSK to use that player, and put it on and off air |
| Recording / streaming | Go live; **Program recording**, **Stop**, **ISO recording** (ISO models) |
| Audio | Faders, mute and AFV for every audio input, with meters |
| PTZ cameras | Talks to the cameras directly (works with every GoStream): pan/tilt, zoom, home, presets (tap to go, hold to save), speeds, auto/manual focus with near/far and focus once, PTZOptics Move SE auto-tracking on/off and subject select |
| Multi Source | 12 quick layouts, drag and resize windows, crop, shapes (rectangle, square, rounded, circle, pill, banner, tall slice), corner rounding, border width and colour, show/hide each layer, saved layouts that apply instantly or animate |
| Multiview | Pick a layout and put any source in any box, audio meters, safe-area marker |
| Switcher menu | The switcher's own settings, read from the switcher and changed right away: inputs, outputs, transitions, keys, DSK, colours, audio mixer, auto switching, media players, AUX sources (NDI/RTMP/SRT), recording, storage, streaming, network |
| Layout | Show, hide and reorder panels, button size, buttons per row, Program+Preview or Preview+CUT, rename sources |
| Pop-out windows | **Pop out** opens a panel in its own window that you can drag to another monitor and size as you like; the desktop app remembers each window's place and reopens it next time. **Dock** puts it back |
| Demo | Try everything with pretend switchers |

Saved layouts, cameras, presets and source names are kept on the booth computer and shared with every screen.

Keyboard: **1–9** preview · **Space** cut · **Enter** auto.

## How it talks to the switcher

GoStream switchers use OSEE's GoStream protocol: JSON messages over TCP port 19010, each framed as `EB A6 | 00 | length | JSON | CRC-16/Modbus`. Switchers are found with mDNS (`_oseectrl._tcp`) and, on networks that block that, a quick scan of the local subnet for port 19010. The app reads the model, inputs and names from the switcher, so it adapts to whichever GoStream it is connected to.

PTZ cameras: PTZOptics VISCA over UDP 1259 or TCP 5678, or Sony VISCA over IP on UDP 52381. Move SE auto-tracking uses presets 150/151 (firmware from January 2026) or the camera's web command on older firmware.

## Development

```
npm install
npm test            # protocol and booth-server tests (no switcher needed)
npm run fake        # a pretend GoStream on port 19010, for trying the app without a switcher
npm start
```

Pushing to `main` builds the Windows, Mac and Android installers on GitHub and publishes them as a release.


## Stream Deck

The `streamdeck/com.sbranha.gostreamremote.sdPlugin` folder is a plugin for the Elgato Stream Deck app (version 6.4 or later, Windows 10+ or macOS 10.15+). GitHub builds it into `GoStream-Remote-StreamDeck-<version>.streamDeckPlugin`; double-click that file to install.

The plugin talks to the GoStream Remote booth computer (it does not talk to the switcher directly), so the switcher, cameras, saved lower-third pages and saved Multi Source layouts are the same as in the app. It looks on the same computer first, then on the network (UDP 47833), or uses the address typed under **Booth computer** in any key's settings.

The plugin includes a ready-made profile, **GoStream Remote XL**, that the Stream Deck app offers when the plugin is installed (rebuild it with `python3 tools/make_streamdeck_profile.py`). Its layout (8 × 4), with Scene 1–3 where the layout keys were:

| | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Row 1 | Preview 1 | Preview 2 | Preview 3 | Preview 4 | Preview 5 | Preview 6 | CUT | AUTO |
| Row 2 | Cam 1 preset 1 | Cam 1 preset 2 | Cam 1 preset 3 | Cam 2 preset 1 | Cam 2 preset 2 | Cam 2 preset 3 | Camera follow | Fade to black |
| Row 3 | Lower third: Pastor | Lower third: Worship | Lower third 3 | DSK 1 | Key 1 | Layout 1 | Layout 2 | Layout 3 |
| Row 4 | Record Program | Record ISO | Stop | Go live | Program 1 | Program 2 | Program 3 | Program 4 |

Test: `node --test test/streamdeck.test.js` runs the plugin against a pretend Stream Deck app, the booth server and a pretend GoStream.


## Scenes, undo, live picture, layouts folder (1.3–1.4)

- **Scenes** (store key `gsr-scenes`): each step optional, run in this order: Multi Source layout, preview source, camera follow off, camera preset, camera follow on, lower-third page, DSK, then CUT/AUTO.
- **Undo/redo** keeps up to 60 copies of the four Multi Source windows on each screen.
- **Live picture** uses `getUserMedia`, so it works on the booth computer (localhost); the Electron app allows camera access only for its own local pages.
- **Layouts folder**: `Documents/GoStream Remote/Layouts` on the booth computer (`src/layouts.js`). Every `.json` (GoStream Remote) or `.vumspreset` (VU GoStream Controller) file there is a layout in the top row.
