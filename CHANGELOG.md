# Changelog

## 1.9.18
- **Updates on a Mac are quicker.** The new version is copied while you keep working, so Restart and update only has to switch over. On a slow Mac, the old one could come back if you opened it too soon.

## 1.9.17
- **Fixed: the right PIN could be turned away.** A screen could get locked out for 30 seconds before anybody typed a PIN, and it didn't say so. Now only real wrong guesses count, and it tells you if a PIN is wrong or how long to wait.
- **You only type the PIN once on each computer or phone.** It used to forget it every time the window closed.
- On a Mac, if a new version is put in place while the old one is still running, the old one closes and the new one opens when you click it.

## 1.9.16
- **Fixed on a Mac:** an error could pop up if the app was brought to the front while it was still starting.

## 1.9.15
- **Android:** On a phone, updates go right over the top from now on. **If you already have the Android app, take it off this one last time,** then install the new one.
- **Fixed: a Mac could say GoStream Remote "is damaged and can't be opened" after downloading it.** The Mac app is signed properly now. A Mac will still ask the first time: open System Settings, then Privacy & Security, and click Open Anyway.

## 1.9.14
- **On Mac again.** 1.9.13 never got its Mac download, so Macs stayed on 1.9.12. This one has everything from 1.9.13 for Windows, Mac, Android and Stream Deck.
- **Cleaner sample text** on one of the lower-third templates in Graphics.

## 1.9.13
- **Fixed: ProPresenter lyrics said "Can't reach the ProPresenter computer" when it was connected.** That happened when no slide was live yet, like right after ProPresenter is opened. It now says it's connected, with no words on the live slide.
- **Better at getting back to a slow or restarted ProPresenter.** It waits longer for an answer, starts a new connection when the old one goes dead, and says which problem it is.
- **A connected light by the Connect button,** on the ProPresenter tab in Graphics: green is connected, red is not, with the reason next to it.

## 1.9.12
- **Fixed: typing in a Graphics text box could change what was on the air.** In the boxes that hold more than one line, the space bar did a CUT, Enter did an AUTO and the number keys changed preview, and the space never got typed. Now those keys only type. The switcher shortcuts also stay off whenever Graphics is open.
- **Fixed: you couldn't see what you typed in light mode.** Those same boxes used white letters on a light background.

## 1.9.11
- **HDMI output, built in.** In Graphics, the app can show your graphics (or any web page, like overlays.uno) full screen on a second screen, so this computer's HDMI goes into a switcher input and is keyed there. For the Deck, Duet and Omni 12 ISO, which have no web browser built in; it works on a Duet 8 ISO too. Black for a Luma key or green for a Chroma key, "See it in a window" to look first, and it comes back by itself after a restart or an unplugged cable.
- **Each demo switcher matches the real one.** The Deck and Duet demos used the Duet 8 ISO's menu. They now have their own: In 1 to 4, Aux, Still 1 and Still 2 (with keys), one DSK, two Multi Source windows, and no web browser, ISO recording, SRT or RTMP inputs. The Omni 12 ISO's menu no longer offers a web browser. The real switchers' menus are fixed the same way.
- **Back panel.** A new button at the top shows the back of your switcher with your own names on the plugs, so you can see what's plugged in where. Outputs say Program, Preview or Multiview, from how the switcher is set. On a Duet 8 ISO it reads the input mode, so each name is on the right HDMI or SDI plug. On a Duet, an input that uses SDI says so under its HDMI port. On a Duet or Omni 12 ISO, tap a port to say which plug you use. You can also write down what's in any other plug. It's only a map; it doesn't change the switcher.
- **Clearer address for watching program.** The line under Multiview said "church Wi-Fi" even when the app was running somewhere else. It now says the phone has to be on the same network as this computer.

## 1.9.10
- **Graphics says what works on your switcher.** Send to switcher, ProPresenter lyrics and web page lower thirds use the web browser built into the Duet 8 ISO (MP2 and MP2K). On a Deck, Duet or Omni 12 ISO the app now says so, hides Send to switcher, and shows the steps for using a computer on an HDMI input instead. Nothing changes on a Duet 8 ISO.

## 1.9.9
- Public release of everything from the 1.9.3 to 1.9.8 test builds: ProPresenter lyrics and Bible verses in Graphics, paint-stroke boxes that work with pictures, gradients and shadows, and graphics that slide all the way on and off.

## 1.9.8 (test build, Windows only)
- **Songs in CAPITALS:** a new choice for ProPresenter lyrics, under Content. Songs show in all capitals and Bible verses stay as written. (CAPITALS under Text still does everything.)
- Includes everything in 1.9.7.

## 1.9.7 (test build, Windows only)
- **Graphics can slide all the way on and off the screen.** Motion and effects, "Comes in and goes out": left side, right side or bottom, with no bounce and no fade. The older slides only move a little while they fade. With lyrics, a blank slide, a Clear or Off slides the whole bar away, and it slides back in on the next slide with words.
- **Bible verses:** the verse number is smaller than the words, and the reference (Luke 2:40) is smaller and all the way to the right on its own line. Only slides with a reference line are changed; songs stay as they are. It can be turned off under Content.
- Includes everything in 1.9.6.

## 1.9.6 (test build, Windows only)
- **Gradients work with the paint-stroke box.** It used to show only the first color.
- Includes everything in 1.9.5.

## 1.9.5 (test build, Windows only)
- **The box shadow follows the paint-stroke edges.** "Shadow under the box" used to draw the shadow of a plain rectangle, which showed as a straight line past the brushed edge.
- **Frosted glass is gone.** The graphics page can't see the camera picture, so it could never blur it; on the switcher it only looked like a faded box. Graphics that used it keep their color and see-through setting. The Glass template is now called See-through.
- Includes everything in 1.9.4.

## 1.9.4 (test build, Windows only)
- **A picture behind the words follows the paint-stroke edges.** With "Paint-stroke box" on, the picture used to cover the brushed edges with a plain rectangle; now it is cut to the same brush shape.
- Includes everything in 1.9.3.

## 1.9.3 (test build, Windows only)
- **ProPresenter lyrics in Graphics.** A lyrics lower third shows the words on the live ProPresenter slide, on the same graphics page the switcher already uses, so whoever clicks slides for the room runs the stream's lyrics too.
  - Set up once on the booth computer: Graphics, **ProPresenter** tab, type the ProPresenter computer's address and port (ProPresenter: Settings, Network). Needs ProPresenter 7.9 or newer. It only reads the words; no NDI, no video, no password.
  - Two ready-made looks: clear (nothing behind the words) and on a bar. Color, font, place and a picture behind the words are changed like any other graphic.
  - A blank slide or a Clear in ProPresenter takes the words down. Slides with a lot of words get smaller letters to fit. Only one lyrics graphic is on at a time.
  - If the connection drops, the last words stay up to 10 seconds, then leave; it reconnects by itself.
  - The ProPresenter computer's address is never sent to phones, other screens or exports.

## 1.9.2
- Updates are checked against GitHub's SHA-256 before they are used, and a damaged download is replaced instead of being opened again.

## 1.9.1
- Fade to black fades the sound too unless you turn it off (the "FTB fades sound" button now starts out on).
- A tip link at the bottom of Layout.

## 1.9.0
- Public release of everything from the 1.7.1 to 1.8.26 test builds: Graphics, the rebuilt Follow a person, the new Recordings browser, camera order and undo, and addresses kept off phones.

## 1.8.26 (test build, Windows only)
- **Addresses stay off phones.** Phones and other screens on the Wi-Fi no longer get the booth computer's address, and the bar at the top no longer shows the switcher's address (just its name). The booth computer still shows its links for phones, and the switcher and camera addresses are still where you set them up.
- Includes everything in 1.8.25.

## 1.8.25 (test build, Windows only)
- **Follow the same person on several cameras at once** (different angles, e.g. three close-ups for social media shorts). While a camera is following someone, its Follow window has **Also follow them on** with a button for each other camera. That camera's picture is searched for someone who clearly looks like the person being followed (clothes colours and build); if it's clear, that camera starts following them by itself, keeping its own zoom. If no one there clearly looks like them, or two people look alike, it says so and you tap them in that camera's own Follow window instead.
- Includes everything in 1.8.24.

## 1.8.24 (test build, Windows only)
- **Fixed: Follow a person went to the Christmas tree.** The person finder sometimes mistakes a decorated tree for a person, and 1.8.23 was too forgiving about taking it. Now:
  - anything the finder isn't sure is a person is only taken if it clearly looks like the person you picked;
  - one fixed limit on how different someone may look (1.8.23 allowed far more after a moment's gap);
  - everyone is also checked against how the person looked when you tapped them, so the learned look can't drift onto something else;
  - it only learns more of their look from pictures that clearly match.
- **Loses the pastor less:** each picture it takes a second, closer look around where the person is, so someone far from the camera (small in the shot) is found much more reliably.
- **Keeps up with a pastor who moves fast:** when it loses sight of someone who was walking, it keeps turning with them for up to 1.5 s (easing off) instead of stopping after 0.6 s; near the edge of the shot it may turn faster than usual to keep them in.

## 1.8.23 (test build, Windows only)
- **Fixed: Follow a person flung the camera off the person the moment it started.** 1.8.22 assumed a wide camera view and turned zoomed-in church cameras several times too fast. Now it:
  - starts by assuming a zoomed-in view and turns slowly for the first moment, then opens up gradually;
  - never turns faster than the older follower did (gentle 6, normal 10, fast 16);
  - measures how far the camera really turns at your zoom within a second and adjusts (remembered per camera);
  - stops a move at once if it ever turns past the person, and slows down for that camera from then on (the log says "turned too fast for this zoom").
- **No more quiet fall back to the older follower** (the one that locks onto things that aren't people). If the person finder can't run on a computer, the Follow window says so in plain words and the camera doesn't move.
- Messages like "No one found there" now stay on screen instead of flashing away.
- The person finder now always runs on the processor (the graphics-card route can give wrong answers with some graphics drivers).

## 1.8.22 (test build, Windows only)
- **Follow a person, rebuilt to work like a camera operator.** The old follower tracked a patch of picture; this one finds the actual people in every picture and keeps hold of the one you picked. It works the same on every PTZ camera (Camera 1, the Move SE and Camera 3), so the Move SE no longer needs its own tracking.
  - **Finds people:** a small AI person detector (YOLOX-Nano) runs on the booth computer (on the graphics card when Windows allows it, otherwise the processor), about 10 pictures a second per camera. In the Follow window the people it found are outlined (in that window only), so you just tap the one to follow.
  - **Stays on that person:** it keeps a few pictures of what they look like (clothes colours and build) and only learns more when it's certain it's them. Each picture it takes the person who is where they should be *and* looks like them. When two people cross or stand together and it can't clearly tell which is which, it holds the shot instead of guessing, so it doesn't bounce to the person they walk past. When it loses them it waits for *them*: someone else stepping into the gap isn't taken.
  - **Moves like an operator:** the camera's own movement is measured from the pictures, so it knows how fast the person is really walking. It turns at their speed plus a gentle pull to the middle, eases into and out of every move, lets them move a little before reacting, leaves room ahead of someone walking, and corrects harder near the edge of the shot. How far the camera turns at each speed is learned while following (and remembered per camera), so it fits any zoom.
  - Zoom is still never changed. Moving the camera by hand still stops following.
  - If the person finder can't start on a computer, the app falls back to the older follower and says so in the Follow window's log.
- The approach is adapted from Churchfront Video's auto tracking (Apache License 2.0); credits and licences are in the app's models folder (NOTICE.md).

## 1.8.21 (test build, Windows only)
- **"File not found" in Graphics can be cleared:** each missing file gets its own line saying which graphics use it (or that none do), a **Show me** button that selects the graphic that uses it, and **Forget it**, which (after asking) stops the app looking for the file. Graphics that used it keep everything else. The file itself is never deleted. Before, there was no way to remove a file you'd browsed to once, so the warning stayed for good.

## 1.8.20 (test build, Windows only)
- **Graphics in its own window:** the Graphics button opens Graphics in a separate window (desktop app: a real window you can move to another monitor; browser: a pop-up window), so the switcher stays usable in the main window at the same time. Pressing Graphics again brings the same window forward; Close shuts the window. Its size and place are remembered, and it reopens if it was open when the app was closed. Phones and narrow screens keep the old view over the screen.

## 1.8.19 (test build, Windows only)
- **Follow a person finds them again:** after about a second without them, it looks across the whole picture for someone in the picked person's colours (best 5 places) and checks each against their look; it locks back on only with a strong match (their colours and a clear picture), so it still never jumps to someone else. Before, it only looked near where they were lost, so someone coming out the other side of the Christmas tree wasn't found.
- **Remembers the picked look:** the person's look from when you picked them is kept as well as the learned one, so hiding, turning or bending down can't spoil it; both are tried when the picture isn't clear.
- **Bending down:** a shorter (crouched) version of the person is tried too, so bending down no longer loses them for long.
- The Follow window's log says when it found them again and how (nearby / searched the whole picture).

## 1.8.18 (test build, Windows only)
- **Follow a person on older cameras:** the Move SE moved but older PTZOptics cameras sat still, while their arrows worked. Following used speeds down to 1, which older cameras barely move at, and sent a new command for every small speed change (up to 10 a second). Now:
  - **Slowest speed that moves this camera** (per camera, 1–10, starts at 3) in the Follow window, with **◀ Test 1 s / Test 1 s ▶** buttons that turn the camera at that speed so you can see it move.
  - Commands: a change of direction or a stop goes at once; a speed change only when it changes by 2 or more, at most 5 a second; a move is repeated every 1.5 s in case the camera missed it.
- **Log** in the Follow window: each move sent (with its bytes), what the camera answered (OK / done / error such as "busy" or "not understood"), and what the tracker saw (Following / Lost, how sure, colour match, where across the picture).

## 1.8.17 (test build, Windows only)
- **Follow a person on live video:** the booth computer reads each camera's RTSP stream with FFmpeg (now bundled with the app) and keeps the newest frame (about 10 a second, 640 wide). Tries /2 (the smaller second stream), /1, /stream2, /stream1 and remembers what works. One reader per camera, stopped 20 s after the last use; restarts by itself if the stream drops. Edit cameras: "Video for Follow a person" (Live video from the camera (RTSP), the default, or Still pictures), RTSP port, stream, and a login only if RTSP authentication is on.
- **Tells people apart by colour:** the colours of the picked person are kept; a spot that doesn't match isn't followed, and the tracker only learns from clear pictures of the right person, so someone walking in front no longer takes over.
- **Safety stops:** the camera stops turning if the video stops coming (0.7 s), if what it follows reaches the edge of the shot, and if it keeps turning but the person only gets further away while the tracker isn't sure ("Not sure it's still the right person: holding the shot").
- Only one picture loop per camera, and pictures asked for before the person was picked are ignored (they could send the tracker the wrong way at the start).

## 1.8.16 (test build, Windows only)
- Follow a person: the booth computer asks the camera for its picture with Chrome's own network code (Electron net), so the camera sees exactly what the Chrome browser sends, and the camera's login (simple or Digest) is answered when the camera asks. The plain way stays as a fallback.

## 1.8.15 (test build, Windows only)
- **Camera order:** Edit cameras numbers the cameras and gives each ▲ / ▼ to move it. The camera buttons in PTZ Cameras (and scenes' camera lists) follow the same order, on every screen.

## 1.8.14 (test build, Windows only)
- Follow a person: the camera picture is asked for with the headers a web browser sends (User-Agent, Accept, Referer); some camera web servers answer "400" without them.
- When a camera still refuses, the message includes the start of the camera's own answer.
- Logins with characters like ! or * now work in the "login in the address" try; also tries /cgi-bin/snapshot.cgi?loginuse=&loginpas=.

## 1.8.13 (test build, Windows only)
- **Follow a person finds the camera's picture by itself:** the booth computer tries the picture address set in Edit cameras, then the other usual ones (/snapshot.jpg, /snapshot1.jpg, /snapshot0.jpg, /cgi-bin/snapshot.cgi, …, and the login in the address, ?user=&pwd=). The one that works is remembered and shown in Edit cameras. Fixes "the camera answered 400".
- Cameras that answer 400 to the simple login are asked again so they can request their own (Digest) login.
- Clearer messages: a wrong user name or password says so; otherwise the message lists what the camera answered for each address.

## 1.8.12 (test build, Windows only)
- **Fixed:** the Edit cameras list was rebuilt every time the screen refreshed (many times a second), so it jumped while you used it and a click could land on "Remove Camera 1". It is now only rebuilt when something in it changes, and keeps its scroll place.
- **Removing a camera asks first**. Removed cameras are kept, with their settings and presets, under **Recently removed** at the bottom of Edit cameras, with **Put back**.
- Deleting a saved lower-third page or a saved Multi Source layout now asks first too, and is written to the same removed log (last 30).

## 1.8.11 (test build, Windows only)
- **Fixed:** in Edit cameras, the camera user name and password boxes (for Follow a person) lost what you typed whenever the screen refreshed, so you couldn't type in them.
- Follow a person: cameras that ask for a **Digest** login (not just the simple kind) now send their picture once the user name and password are filled in. A wrong login now says "the camera did not accept the user name and password".
- Test builds now make the Windows installer only. Mac, Android and the Stream Deck plugin are built for the real release.

## 1.8.10 (test build) — recordings folders, ISO channels, follow a person
- **Recordings, like File Explorer:** the Recordings window now opens the switcher's drive one folder at a time, only when you click into it. Before, it read the whole drive at once (Downloads, the Recycle Bin, every service) and the switcher stopped answering part way ("timeout"). Breadcrumbs, Up, Refresh, search and sort in each folder, folder dates, and an **ISO recordings** button that jumps straight to ISO_record. The Recycle Bin and System Volume Information are hidden.
- **Download whole folders:** tick folders (CC, CC_2, a dated folder…) and/or files and press Download selected, or use Download folder on a line. A folder is copied with everything in it (folders inside too) into a folder of the same name, so CC/In1.mp4 and CC_2/In1.mp4 never get mixed up. The download list shows one line per folder with its total progress; Retry failed retries just the files that didn't copy. A slow switcher is asked again (up to 3 times) instead of stopping.
- **ISO channels fixed:** the switch for each channel now waits for the switcher to confirm. The app sends the value the way the switcher reports it (1/0 or true/false), asks back, and tries the other way once if the switcher didn't take it; what works is remembered. A channel only shows "Recording" when the switcher says so, and a Details box shows exactly what was sent and answered.
- **Follow a person (any PTZ camera):** new button in PTZ Cameras. Frame the shot, draw a box around the person in the camera's picture (or tap them), and the app keeps them in the middle by panning and tilting gently. The zoom is never changed. It only looks near where the person was, so it doesn't jump to someone in the audience or someone walking past; if it loses them it holds the shot and picks them up again when they reappear. Nothing is drawn on the video (an optional dot shows only in the app's own window). Speed (Gentle / Normal / Fast) and "Follow up and down too". Moving the camera by hand stops it. Pictures come from the camera (PTZOptics /snapshot.jpg, set per camera in Edit cameras, with an optional camera login) through the booth computer. Each camera can follow its own person at the same time.
- The Move SE's built-in tracking is now "Camera's own tracking (Move SE)", kept as a backup; turning on one turns off the other so they don't fight.

## 1.8.9 (test build)
- **Fixed (Windows):** after a pop-up question (like "Delete 3 graphics?") or the Browse file picker, text boxes such as the Weather town box could stop taking clicks and typing until you switched to another window and back. The app now takes the keyboard back right after every pop-up and file picker, and whenever its window comes to the front.

## 1.8.8 (test build) — pictures only
- **Video is taken out of graphics.** The GoStream's media players show pictures and web pages, not video, and the GoStream streams by itself, so there's no OBS or vMix in between. Graphics use pictures only: PNG, JPEG, WebP and **animated GIFs** (which do move on the switcher). The "Graphics go to" choice from 1.8.7 and the video self-test from 1.8.6 are removed. A graphic that had a video shows its color instead, with a note to pick a picture.
- "Full screen + video" countdown template renamed "Full screen countdown". "Behind the graphics" now reads "Transparent (MP2K key)".
- **Fixed:** the last row of add buttons (Scoreboard, Weather) was hidden behind the pinned "Tick all" bar.

## 1.8.7 (test build) — no video on the GoStream
- New **"Graphics go to"** choice in the Graphics window: **GoStream switcher** (the default) or **OBS, vMix or a computer**.
- On the GoStream, video is left out, because the switcher's media players only show stills and web pages, not video. The video pickers are hidden, uploads and Browse only offer pictures, and a graphic that already has a video shows its picture or color instead, on the switcher and in the preview. A note in the editor says why.
- Pick **OBS, vMix or a computer** and every video option comes back as before. Nothing you made is deleted.

## 1.8.6 (test build) — why a video won't play on the switcher
- The graphics page now **tests its own browser** a few seconds after it loads: it quietly plays three tiny clips (MP4 H.264, WebM, H.265/HEVC) and tells the booth what worked. The result shows in the Graphics window under "Behind the graphics", with advice (use H.264 MP4s, or play the video on the switcher's own media player).
- When a video won't play on a graphics page, the Graphics window now says why: the browser won't start videos by itself, it can't play that kind of file, or it still hasn't started after 12 seconds (too big). Before, the page gave up silently.

## 1.8.5 (test build) — see-through graphics page
- The graphics page can now be used exactly like overlays.uno on a GoStream: load it into MP2 as a Browser and key it with **Type Luma · Fill source MP2 · Key source MP2K**. The see-through parts come from the page itself, so dark boxes, frosted glass and soft shadows stay on Program, with no green.
- **Transparent is now the default** for new setups. If you already use green, your setting is kept.
- The exact switcher key settings are shown under "Behind the graphics" for whichever background you pick, and after Send to switcher.
- **Fixed:** the graphics page briefly showed solid green while loading, and stayed green if it couldn't reach the booth computer. It now starts see-through.

## 1.8.4 (test build) — motion
- **Build:** a new way for any graphic to come in. Its parts move one after another (box, accent line, photo or icon, name, title, then the extras) with a fast start and a soft, bouncy landing, and leave in reverse. Styles: Wipe open, Slide and settle, Pop with bounce, Lines rise up, Drop in, Draw on, Typing, Blur into focus, Flip down. Choose how it goes out, the speed, the gap between parts and how much bounce. **▶ Play** replays it in the preview without going on air. Graphics you already made keep moving as before until you pick a Build.
- **Live extras** on lower thirds and text: bouncing sound bars, a pulsing dot, a check badge, and a spinning ring around a round photo.
- **New templates (Podcast & creator):** podcast host with sound bars, guest with photo ring, creator profile card, follow pills, ON AIR badge, live podcast with mic, new episode tag, big bold name, paint stroke, thin line minimal, breaking news, accent line, bright call-out chip, and "now talking about". All original designs.
- **New show packs:** Podcast pack (moving) and Creator pack (moving).
- New box options: paint-stroke edges, and a label tab as plain text. New icons: headphones, sound wave, follow, share, sparkle, trophy, coffee.
- The built-in lower thirds now use a Build too when you add them from Templates.

## 1.8.3 (test build)
- **Fixed:** Weather "Find" said "Nothing found" for a town with its state, like "Albertville Alabama". It now finds the town and picks the right state; "Albertville, AL", "Albertville, Alabama" and "Albertville Alabama" all work, and a country works too ("Albertville France").

## 1.8.2 (test build) — clean-up and fixes
- **Delete many graphics at once:** "Tick all" at the top of the Graphics list, a tick on each group to pick the whole group, and a red **Delete** button. It asks first, says if any are on air, keeps locked graphics, and one **Undo** brings them all back.
- The picked bar (Put in group, Clear, Delete) stays at the top of the list while you scroll.
- **Fixed:** Open in browser, Second page, Quick-fire panel and Host view did nothing in the desktop app. They now open in your web browser.
- **Fixed:** a change made in the last moment before closing the app could be lost; it is now saved on close.

## 1.8.1 (test build) — reliability and live safety
- **CLEAR ALL** (Graphics window, quick-fire panel, new Stream Deck key): every graphic off, running sequences stopped, and sequences, repeats, schedules and camera names paused until **Resume**. The operator can still show graphics by hand.
- **Fade to black** (with "take graphics off" on) now does the same, so a running sequence can't bring a graphic back after you fade out.
- Sequences can be **paused, resumed and stopped**; what's running shows at the top of the Graphics window and on the quick-fire panel.
- Graphics that leave by themselves still leave after the booth app restarts (the time is saved); graphics pages also take them down on time if the booth computer can't be reached.
- **Export** is now a ZIP written as it goes (big videos no longer fill memory); 1.8.0 export files still import.
- Graphics that are off stop playing their videos and animations.
- Graphics pages (no PIN) only get what they draw: no file paths, comments, saved shows or settings.
- A picture or video used from the booth computer reloads when the file changes, and "file not found" shows if it is moved.
- Count-up timers can't go below 0:00; repeated graphics in a reorder are ignored.
- Paste style, line up and Looks wait for **Update** while Edit off air is on.
- Problems are shown in the Graphics window: graphics that couldn't be saved, files not found, and pictures or videos the graphics page couldn't load (the page reports them).

## 1.8.0 (test build) — the big Graphics build
- **Build your own:** separate rounded corners for each corner (or link all four), gradients, outline, frosted glass, slanted edges, label tabs, a second line in its own block, logo tiles and round headshots, text outline/glow/shadow, CAPITALS, letter spacing, long text that shrinks to fit; turn, flip, see-through, lock; copy and paste a style; pick several graphics and line them up; centre lines and snapping; Undo.
- **New graphics:** news ticker (label box, speed, clock and temperature at the end, edit while it runs), shapes and icons, emoji stickers, QR codes, polls, scoreboard (+1 buttons, game clock), weather (Open-Meteo, no sign-up).
- **Countdowns:** full screen with a picture or video behind, count down to a time of day, timer that counts up, layouts (numbers, progress ring, flip tiles, progress bar), last 10 seconds turn red and pulse, hold at 0:00 then leave with the transition.
- **Clocks:** box, time with date, analog dial.
- **Lists:** names list with Next / Previous on one lower third, sermon points that build up, lyrics / caption lines, social handles and sponsor logos that take turns; import from CSV or Excel, or read a Google Sheet.
- **Moving pictures:** GIF, animated PNG/WebP and see-through WebM; video loops behind any box, full-screen page or countdown, used straight from the booth computer (Browse this computer…) or uploaded (up to 1 GB).
- **Motion:** spin, pulse, bounce, float, wiggle, shimmer, glow, breathe, fly across (stack them); waving flag, ripple, heat shimmer; 3D: wrap around a can, globe, coin flip, card turn, cube, 3D tilt; new transitions (pop, blur, type in, slide down) and speed.
- **Templates:** a Templates row under the preview (12 lower thirds, clocks, countdowns, text and show screens, extras), show packages (Church Sunday, Daily podcast, News show, Sports), looks (Clean, Bold, Neon, Elegant, Sports) and a brand kit (colours, font, logo — change one, every graphic follows). First-time setup.
- **Running the show:** quick-fire panel (pop-out window or phone), host view for a tablet (show timer with wrap-up warning, rundown, comments), keys F1–F12 / 0–9, Edit off air (changes wait for Update), auto-hide (lower thirds leave after 6 s), Bring back, rundown with Next, sequences (show / wait / hide…), repeat every N minutes, show at a time of day, viewer comment queue, second graphics page, live view and a light that says the graphics page is connected.
- **Stream Deck:** Graphics group (press to show, press again to hide, lit while on), single graphic, countdown, sequence, Next in the rundown or a list.
- **Switcher:** take graphics off on fade to black; show a name the first time a camera goes to program.
- **Save and share:** show files, export / import a graphics package.
- Fonts that come with the app (SIL Open Font License): Inter, Montserrat, Poppins, Roboto, Open Sans, DM Sans, Source Sans 3, Fira Sans, Anton, Archivo Black, Bitter, Lora, Crimson Text, Comic Relief.

## 1.7.8 (test build)
- Graphics: choose which corners are rounded (tick top left, top right, bottom left, bottom right, or press All / Right side only / Left side only / Top only), so the side with the accent bar can stay square.

## 1.7.7 (test build)
- Graphics groups: tick graphics in the list, type or pick a group name and press "Put in group" (or "Take out of group").
- Graphics: drag the extra picture (or its green dot) on the preview however it is set; the first drag makes it "Anywhere" right where it is.

## 1.7.6 (test build)
- Graphics: the extra picture can go "Anywhere (drag it)": drag it on the preview wherever you want and pull its green dot to make it as big or small as you want. It moves with its lower third and can sit in front of or behind the box.
- Graphics groups: give graphics the same group name (e.g. "Guest pastor") and the list shows them together with one Show group / Hide group button.

## 1.7.5 (test build)
- Graphics: the extra picture can go behind the box or outside it, on the left or right. Outside, the whole picture stands on the box's bottom edge and can be taller than the box (a cut-out player sticking up beside the name).
- Graphics: "Rounded corners" is now a slider.
- Graphics page: reloads itself after the app updates, so the switcher's web input never keeps running old graphics code.

## 1.7.4 (test build)
- Graphics: put a picture behind a lower third, text, clock or countdown ("Picture behind the box"), such as another church's banner, with the logo still on top. Fit it as fill, whole picture or stretch; the box colour shows around and through it (use See-through to hide the colour).

## 1.7.3 (test build)
- Graphics: a lower third (or text, clock, countdown) can now run edge to edge. "Box fills the whole width of its frame" stretches the box to its frame, and "Full width (edge to edge)" does that and spans the whole screen in one click.
- Graphics: a Colors section near the top of each graphic — text, second line, box, accent bar — so every colour is in one place.
- Graphics: "Behind the graphics" can be any colour you pick.

## 1.7.2 (test build)
- Graphics (new, top bar → Graphics): design and run your own graphics for the switcher's web page input. Lower thirds (two lines, accent bar, optional logo), text, clock (12/24 h, seconds, date), countdowns (down to zero or counting up; start, pause, reset, ±1 min, label, text at zero, hide at zero), logos/images and full-screen pages (colour or picture with title). Each graphic has its own Show/Hide and comes in with slide, fade or wipe; several can be on at once.
- Designer: live preview of the 1920×1080 page; drag graphics to move, drag the corner dot to resize; font (or upload your own TTF/OTF/WOFF), sizes, colours, box colour and see-through, accent bar, corners, padding, alignment, shadow; upload PNG/JPEG/WebP/GIF pictures.
- The graphics page is http://<booth computer>:8733/graphics (green, blue, black or transparent behind the graphics). "Send to switcher" puts that address in the switcher's web page input; key out the green to lay the graphics over the cameras. Works without a switcher too: open the address in any browser.
- Includes 1.7.1 (recordings on the four-input Duet).

## 1.7.1 (test build)
- Recordings on the four-input Duet (and Deck): follows the SD card when the switcher shows it as a shortcut (sdcard -> /mnt/...), lists folders whose names have spaces by going into them first, falls back to name-only lists, and accepts empty folders answered straight away. Still read only.
- Recordings window: a Details box shows what the switcher answered (folders seen, refused commands, raw lines it couldn't read). It opens by itself when nothing is found.

## 1.7.0
Public release; includes the 1.6.1–1.6.5 test builds below.

**What's new in 1.7.0**

- **Fade to black takes the sound down too:** turn on 🔊 FTB fades sound next to Fade to black, and the sound slides down with the picture and comes back up when you come back. It works no matter where FTB is pressed (the app, a phone, the Stream Deck or the switcher itself) while the app is open on the booth computer.
- **Everything stays in its own box:** when the window or a column gets narrow, the buttons and sliders shrink and wrap to fit instead of spilling outside their panel.

## 1.6.5 (test build)
- FTB fades sound is done by the app now (the switcher's own FTB AFV setting didn't fade the sound): when the program goes to black, from any screen, the Stream Deck or the switcher's button, the booth computer slides the main sound down over the FTB time and brings each channel back to its own level when the picture comes back. Main sound = the PGM/Program/Master channel if the mixer lists one, otherwise every mixer channel. The On/Off setting is shared by all screens.

## 1.6.4 (test build)
- Everything stays inside its own panel when a column gets narrow: CUT/AUTO, rate, keys, Fade to black and FTB fades sound shrink and wrap in Transition & Overlays, and long source names on switching buttons are cut with … instead of spilling out. Checked at widths from 400 to 1920 px in every top-row arrangement.

## 1.6.3 (test build)
- FTB fades sound: sends 1 for on (0 for off). The setting list had this one setting reversed for the Duet/Duet 8 ISO family (0 = Open), so 1.6.2 showed On while the switcher had it off.

## 1.6.2 (test build)
- "FTB fades sound" toggle next to Fade to black: turns on the switcher's own FTB AFV setting, so fading to black also fades the sound (and brings it back when you come back).

## 1.6.1 (test build)
- Program view for a phone: http://<booth computer>:8733/program shows just the Program picture (cut from the full-size multiview capture), full screen, with no buttons. Tap for sound: the switcher's program sound from the capture device's HDMI audio. Works on the church network only; the link is shown in the Multiview panel. Can be added to the phone's home screen.
- The app may now use the capture device's sound input (only that input, and only while someone listens on the Program page).

## 1.6.0
First public release since 1.5.8; includes everything in the 1.5.9–1.5.31 test builds below.

**What's new since 1.5.8**

- **Switching follows your switcher:** buttons show the names set on the switcher (the same names its multiview shows). Each switcher is listed once in Pick a switcher.
- **Real T-bar:** drag it and the switcher mixes live. Pull it all the way down and it takes the transition and stays there; push it back up for the next one, like the switcher's own T-bar.
- **Stills:** see the actual pictures stored in the switcher, and add or replace a still picture straight from the computer.
- **ISO channels:** turn ISO recording on or off for each channel, or all at once.
- **Recordings:** a Recordings window lists the recordings on the switcher's SD card / USB drive and copies them to the computer (read only: nothing on the switcher is changed or deleted).
- **Multiview on any screen:** plug the switcher's multiview HDMI output into a USB capture device on the booth computer and see it in the app, in a pop-out window on a second monitor, and on phones and other computers. Rescan tells you what it found if a device won't show.
- **New layout:** a 3-column top row (Transition & Overlays | Multiview | Switching), switching vertical or horizontal, drag a panel onto another to swap them, panels numbered in Layout, combined Transition & Overlays bar, slimmer audio.
- **Each screen keeps its own layout,** so the booth and the tech room don't change each other.
- **People:** each person has their own saved preset; only the admin sets PINs.
- **Demo mode acts like a real switcher:** pretend cameras 1–8, working T-bar and AUTO, stills, a multiview that follows the layouts with the switcher's audio meters, and pop-out windows. Demo models match the real front panels (Deck, Duet, Duet 8 ISO, Omni 12 ISO).

## 1.5.31 (test build)
- ISO channels: a new button next to ISO recording opens a switch for every channel the switcher can ISO-record (named like the buttons, e.g. TBCAM, CAM 1, PGM), plus All on / All off. Uses recordISOChannelList and recordISOChannel [channel, 1/0], like OSEE's software.

## 1.5.30 (test build)
- T-bar on the real switcher: the app sends where the handle is (top 0 .. bottom 256), like the switcher's own T-bar, and never flips it. 1.5.28 flipped the direction when the handle reached the bottom and then sent "top" on release, which took the transition straight back.

## 1.5.29 (test build)
- Source names: the switcher's short names (the ones its multiview shows, e.g. TBCAM, CAM 1, L3rd) are read too. Buttons show whichever name was changed from the factory one; the small line keeps the input (In 1, In 2...).

## 1.5.28 (test build)
- T-bar works like the real one: after a full stroke the handle stays at that end (bottom or top), and the next stroke goes back the other way. Partway it mixes live in either direction.

## 1.5.27 (test build)
- Pick a switcher: each switcher is listed once. The switcher's network announcement names port 2000, which doesn't take control commands; the finder now uses the control port 19010 when that answers, and drops the duplicate.
- A saved connection on another port that never answers moves to port 19010 by itself.

## 1.5.26 (test build)
- Capture: Rescan no longer asks Windows for "any camera" when the devices are already listed with names (that request could hang 9 seconds when one device is busy). The status line now says to pick the device from the Capture device list.

## 1.5.25 (test build)
- Stills: pictures are read from the switcher's own still memory over the control connection, the way OSEE's GoStream software does it (get stillData [slot, name] -> stillBegin, raw kind-3 packets, stillEnd). The Stills window shows the real picture for every slot; no FTP or SD card needed.
- Add picture… / Replace… store the picture in the still slot itself (set stillBegin [slot, name, size], 30 KB pieces every 20 ms, set stillEnd). PNG only, fitted to 1920×1080; Replace asks first.
- Protocol: packets with a kind other than 0 (raw file data) are now understood instead of dropped.

## 1.5.24 (test build)
- Demo multiview picture follows Monitor multiview: the chosen layout (2 large + 8, quad + large + 8, 2 large + 16), each box's source, red/green tally, the safe-area marker and per-box audio meters. The last box is always the audio screen (only "Audio meters" can be picked there).

## 1.5.23 (test build)
- Demo multiview box 8 drawn like the switcher's own audio screen: STREAM 1–3 tags with checks, RECORD timer, SPACE(TIME); stereo meters per channel (inputs, then mics, then PGM) with dark red/yellow/green scale, bright level, white peak, red on-air tag, dB scale (0/-10/-20/-40) after each group, fader value under each.

## 1.5.22 (test build)
- Demo multiview: box 8 is always the audio meters (one bar per audio channel, grayed when muted), boxes 1–7 are inputs, like the switcher's own multiview. Pop-outs get the meters too.

## 1.5.21 (test build)
- Demo in pop-out windows: the main window shares its demo switcher with pop-outs on the same computer (BroadcastChannel 'gsr-demo': state ~30/s, demo pictures once; pop-out buttons send back to the main window). A pop-out showing the demo doesn't jump to the booth's real switcher; leaving the demo for a real switcher resets the pop-outs.

## 1.5.20 (test build)
- Demo picture: pretend cameras (10-second loops, numbered, own colors, running clock), a live multiview (Preview | Program on top, In 1–8 below, red/green tally). Program output shows Mix/Dip/Wipe while AUTO runs or the T-bar is dragged, keys (lower third), DSKs (the media player's still), Fade to black, media players and Multi Source windows with crops.
- Demo Stills: Add picture / Replace work in the demo (kept in memory on that screen), with made-up starter pictures.

## 1.5.19 (test build)
- Stills show the actual pictures: GET /api/stillimg reads the file from the switcher's picture folder (read-only FTP, one at a time, kept in memory up to 120 MB; new uploads go straight into that memory). Only folders found by Look for pictures, only image names.

## 1.5.18 (test build)
- Stills window: the 32 still slots (read with `still` get, as the Companion module does) and which one each media player shows (`mediaPlayer` set [player,'Still',slot]).
- Add picture / Replace: the browser fits the image to 1920×1080 PNG; the booth computer finds the switcher's picture folder over FTP (images/stills/pictures, up to 2 levels deep) and adds it as a NEW file (ftp.js STOR only when allowUpload; never replaces: "name (2)"); then `still` set [slot, path] using the same path style as the switcher's existing stills. Not yet verified on hardware: whether the switcher accepts `still` set, and its path style.

## 1.5.17 (test build)
- Rename button on the Switching panel (both views), not only at the bottom of Layout. Rename mode has "Use the switcher's names" to forget names typed in the app, so the names set in the switcher (longName) show again.

## 1.5.16 (test build)
- Demo switchers match the real front panels: Omni 12 ISO In 1–8, Aux 1–4, MP 1–2, Multi Source, 4 keys, 15 audio channels; Duet 8 ISO In 1–8, MP 1–2, Multi Source, 10 audio channels; Duet and Deck In 1–4, MP 1–2, Multi Source. New "Lounge" GoStream Duet demo. Buttons per row auto = 8 when there are more than 10 sources. Demo lower-third player DSK buttons point at MP 1/MP 2.

## 1.5.15 (test build)
- Fix: Pop out on the Multiview panel did nothing in the desktop app and the panel vanished (mvv was missing from the app's pop-out list). Unknown panels now re-sync instead of disappearing.
- The popped-out Multiview window on the booth computer takes over the capture device (with its own device picker, Rescan, quality); the main window lets go of it, and takes it back when docked. The stopping window tells the booth server it stopped sending, so the other takes over at once.

## 1.5.14 (test build)
- Drag a panel by ⠿ onto another panel and they swap places, including top-row columns ("Drop to swap" highlight). The page scrolls while dragging near the top or bottom.
- Switching can be vertical or horizontal anywhere: the Vertical/Horizontal button works in the side column too (side columns start vertical until you choose).

## 1.5.13 (test build)
- Main window uses 95% of the width (no 1500px cap).
- Top row with 3 columns (L.top, per screen): default Transition & Overlays | Multiview | Switching. Any panel can go in any column from Layout; a panel in a side column is laid out narrow (Switching goes vertical). Pop the Multiview out and put Multi Source in the middle.

## 1.5.12 (test build)
- Transition and Overlays combined into one full-width bar, "Transition & Overlays" (smaller buttons; keys then DSKs in order). The separate Overlays panel only shows in Boxes mode or when Transition is hidden/popped out.
- Real-looking vertical T-bar (drag, or arrow keys / Page keys / Home / End). Sends the position about 30 times a second while dragging, so the switcher mixes live; all the way down finishes the transition. Screens don't redraw mid-drag.
- Test switcher: tBar 256 completes the transition.

## 1.5.11 (test build)
- Transition and Overlays as full-width bars (L.bars, default on; Box/Bar button in each header and in Layout). Overlays bar lists Key 1…N then DSK 1, DSK 2 in one row.

## 1.5.10 (test build)
- Multi Source window list in order 1, 2, 3, 4 (was 4 → 1). A locked window's eye button is grayed out and does nothing; pressing it shows "Window N is locked".
- Save over: the Saved tab's button saves over the layout you're on (your ★ layout, or the built-in template via a shared override `gsr-tplover`); typing a name saves a new one; Restore template removes the override. Scenes use the override too.
- Vertical switching (L.vert): one panel, Program column left, Preview column right, one row per input; toggle in the panel header and in Layout.
- Audio: small faders across the full width (default), "Bigger" button / Layout setting for the old size.
- Panels: drag by the ⠿ handle; Layout has a position number per panel (type 1 and it goes first, the rest move down).
- Each screen keeps its own layout (gsr-screen-<ip> in localStorage, never shared); source names stay shared.
- People (src/people.js): named presets stored on the booth computer, loaded on any screen; optional PIN per person, set only by the admin (admin PIN); PINs salted+hashed, never sent to screens, 5 wrong tries = 30 s wait. Auto-saves the person's preset when they change the layout.
- Capture: Rescan never hangs or stays silent: 6–12 s timeouts on device list / permission / open, devices listed even when Windows hides names or IDs, a "Found N video devices · camera access …" line, and privacy-settings button when nothing is found.
- Booth server drops screens that stop reading events (>2 MB waiting) instead of buffering forever.

## 1.5.9 (test build)
- Multiview / live-picture capture (ui/index.html): one shared getUserMedia stream per device (capOpen/capClose), so the Multiview panel and the Multi Source live picture never open the same device twice. Mode ladder 1080p30 → 1080p → 720p30 → 720p → device default. Errors mapped by name (NotAllowed/privacy, NotFound, NotReadable/TrackStart = busy in another program, Overconstrained, Abort). devicechange listener: re-enumerates, reconnects the saved device when it's plugged back in; track `ended` → "disconnected, reconnects on its own". Rescan and Retry buttons. Saved device shown as "(not plugged in)" while missing. Frame watchdog (requestVideoFrameCallback + 32×18 luma sample): "no picture" and "blank picture, check the HDMI output is set to Multiview" hints. Status line: device · resolution · fps.
- Electron (src/main.js): permission handlers accept media only from this computer's own pages (127.0.0.1 / localhost / [::1]), using requestingUrl, securityOrigin or the page URL; video only, never microphone. New IPC capture:info (platform, OS camera access status), capture:openPrivacy (Windows/macOS camera privacy page), capture:setCompat (Windows Compatibility mode: --force-directshow and MediaFoundationD3D11VideoCapture off, app restarts).
- Booth server (src/host.js): one multiview sender at a time (X-GSR-Src); a second window, e.g. Chrome on the same computer, is told `other: true` and shows "Another window here is already sending" instead of interleaving frames.
- Recording Manager (new src/ftp.js, src/recordings.js, Recordings window): read-only FTP client (command allow-list; EPSV then PASV using the control connection's address; MLSD or Unix/DOS LIST; REST resume). Scans every storage folder on the switcher (no hard-coded names), groups ISO sessions, search and sort, download files/selection/whole sessions, queue with progress, speed, ETA, cancel, retry, automatic retry with resume on network drops. `.part` files with size check, MP4/MOV top-level box check (ftyp/moov, lengths add up), never overwrites (same size = skipped, otherwise " (2)"), optional folders by switcher/date, free-space check, Windows-safe names. Refuses to copy while the connected switcher is recording or streaming; asks for confirmation when it can't check. Booth-only download folder and FTP login; the password is never sent to other screens.
- GET /api/state: { connected, switcher, program, preview, recording, streaming } for tally/Companion. COMPANION.md: findings and a hardware checklist.
- Tests: fake FTP server (test/fake-ftp.js) + recordings tests (read-only, resume, verify, no overwrite, busy switcher, unfinished MP4), single multiview sender, /api/state, a second controller on the same switcher.

## 1.5.8
- backgroundThrottling off for app windows, so the multiview frame pump keeps its rate when the booth window is minimized or hidden.
- Website: realistic multiview picture (Duet 8 ISO Layout 1 with the switcher's audio/status box), setup guide pop-up for each app (#guide-gostream, #guide-switch, #guide-v8, with section links like #guide-gostream-mvv).

## 1.5.7
- Multiview video panel (mvv): the booth window captures a USB capture device (getUserMedia), draws JPEG frames on a canvas and POSTs them to /api/frame (loopback + X-GSR only) at 6–15 fps, only while someone watches. Phones and other computers watch /api/video (MJPEG, PIN checked). SSE `video` event carries {live, viewers}; the panel shows up on remote screens only while live, first on phones. Full screen button, quality choice, remembered device.

## 1.5.6
- New Android app, GoStream Switch (android/switcher, com.sbranha.gostreamswitch): talks GSP straight to the switcher (Kotlin port of src/gsp.js), finds switchers by mDNS and a /24 scan of port 19010, manual address and port, PGM/PVW/transition style/CUT/AUTO/FTB, reconnects, keeps the screen on, in-app updates from GitHub releases. Released as GoStream-Switch-Android-<version>.apk alongside GoStream Remote.
- Website: GoStream Switch card, section and download.

## 1.5.5
- Windows all-users installs: open the installer like a double-click (shell.openPath) instead of PowerShell RunAs, which showed no prompt on a test PC.

## 1.5.4
- Windows updates for all-users installs: elevate through Start-Process -Verb RunAs with /S /allusers; reopen the app if declined. Update bar tells Windows users to click Yes.

## 1.5.3
- Update bar uses light-dark() colours so it matches the dark theme. Website pictures retaken in dark mode with realistic names.

## 1.5.2
- App icon: build/icon.png (1024) for Windows and Mac; matching Android adaptive icon foreground.

## 1.5.1
- Version number next to the app name in the top bar (from the booth computer). First release delivered through the in-app updater.

## 1.5.0
- In-app updates. Desktop: checks GitHub 15 s after start and every 6 hours, downloads the installer in the background and shows a "Restart and update" bar; Windows installs silently and reopens, Mac copies the new app out of the .dmg over the old one and reopens (falls back to opening the .dmg if it can't write there). Layout drawer › Updates: version and Check for updates.
- Phones and browsers reload automatically when the booth computer comes back on a new version.
- Android: checks on open, downloads the APK with progress and opens Android's installer (asks once for "install unknown apps").
- Stream Deck: the desktop app installs the matching plugin with its update when the plugin is installed. CI stamps the plugin with the app version. Fixed Nodejs.Version (was overwritten with the app version).

## 1.4.0
- Scenes: one button sets a Multi Source layout, the preview source, a camera preset, camera follow on/off, a lower-third page and a DSK, then CUT or AUTO. Shared on every screen; right-click to edit. New Scenes panel (top of the page) and a Scene key on the Stream Deck.
- Undo and redo for Multi Source (Ctrl+Z / Ctrl+Y and buttons in the top row): drags, resizes, wheel, sliders, shapes, sources, show/hide and layouts.
- Live picture: pick a USB video device (the GoStream's USB-C output) and the real picture shows behind the Multi Source boxes on the booth computer; remembered per computer. Mac asks for camera access the first time.
- Stream Deck XL profile "GoStream Remote XL" ships with the plugin; the Stream Deck app offers it on install (32 keys: preview, cameras, lower thirds, DSK/key, scenes, record/stream, program).
- Android: the build signs with a permanent key once the ANDROID_KEYSTORE_B64 and ANDROID_KEYSTORE_PASSWORD secrets are set, so later updates install over the top.

## 1.3.1
- Multi Source: "＋ Save as new" at the start of the top row saves the windows as they are now as a new layout, with a suggested name like "Quad (edited)".

## 1.3.0
- Multi Source layouts folder on the booth computer (Documents/GoStream Remote/Layouts). Every layout file in it shows in the top row; Save current, Import and right-click Delete write and remove files there. VU .vumspreset files can be copied straight into the folder. Open folder button in the Saved tab. Layouts saved before are moved into the folder.
- Locks no longer stop layouts: clicking a layout changes every window, locked or not. Locks still stop accidental dragging, wheel and slider changes.

## 1.2.13
- Multi Source: saved and imported layouts live only in the top row; the list under Import is gone. Right-click a layout for Apply, Animate into it, Export to a file, or Delete.

## 1.2.12
- Monitor multiview, Duet 8 ISO Layout 1: drawn as the real 10-box layout (big Preview left, big Program right, 8 small below), checked against the real monitor. Standard order keeps the audio meter panel where it is.

## 1.2.11
- Monitor multiview, Duet 8 ISO Layout 2: boxes are drawn where the switcher really puts them (checked against the real monitor). Boxes are numbered as you read the monitor (left to right, top to bottom). Standard order puts Program in the big box. The audio meter panel shows as "Audio meters".

## 1.2.10
- Multi Source: right-click any layout in the top row to Apply or Delete it. Your own layouts are deleted; built-in ones are hidden, and the Saved tab can bring them back.
- Monitor multiview: after switching Layout 1/2 the app reads the boxes back from the switcher.

## 1.2.9
- Multi Source: your saved and imported layouts appear first in the top row of layout buttons (★, gold outline); one click applies them.

## 1.2.8
- Monitor multiview: Standard order (Preview and Program first, then the inputs in order), Save as my default, and Restore my default (layout, boxes, meters and markers, kept per switcher). Monitor only; nothing changes on air.

## 1.2.7
- Multi Source > Saved: Import… (VU GoStream Controller .vumspreset files and GoStream Remote .json files; several at once, or drop files on the panel), Export all, and ⤓ to export one layout. Exported files keep the switcher's own numbers and source ids.
- Fixed: a quick second change to shared settings could briefly be undone by the first one.

## 1.2.6
- Multi Source: a lock on each window (next to its eye). A locked window can't be moved, resized, cropped or reshaped by mouse, wheel, sliders, shapes or layouts; its source and show/hide still work. Shared by every screen.
- The mouse wheel only resizes the window you clicked (selected), not any window the pointer passes over.
- Hidden windows no longer block clicks on the windows under them.

## 1.2.5
- PTZ cameras: "Arrow keys" on/off switch. When on, hold the arrow keys to move the selected camera (two keys for diagonal), let go to stop; Page Up / Page Down zoom. Ignored while typing in a box; stops if the window loses focus.

## 1.2.4
- Multi Source: positions now use the switcher's real scale (X ±16 and Y ±9 reach the screen edges; checked against VU GoStream Controller). The app's picture matches the switcher output, and dragging moves the window the same distance on air. The 12 quick layouts (app and Stream Deck) were redrawn for this scale and all fit on screen.

## 1.2.3
- Multi Source: the switcher follows while you drag, resize or slide (about 20 updates a second), like VU GoStream Controller, instead of jumping when you let go.
- The five tabs stay on one row and the headings are shorter, so nothing wraps.

## 1.2.2
- Multi Source panel fits on one screen: smaller layout buttons in one row, the picture sized to the window, windows in one row, and tabs (Source, Size, Crop, Shape, Saved) instead of one long column.
- New Fit to screen setting (Layout menu, or Ctrl + / Ctrl − / Ctrl 0) to make everything smaller or bigger on each screen.

## 1.2.1
- Multi Source: moving a window up or down now moves it the same way on the switcher (it was backwards). Quick and saved layouts, and the Stream Deck layout keys, are fixed too.

## 1.2.0
- Stream Deck plugin (Elgato Stream Deck app, Windows and Mac): preview/program source keys with live red/green tally, CUT, AUTO, fade to black, key/DSK on air, program/ISO recording and stop, go live, camera presets (tap to recall, hold to save), camera follow on/off, lower-third pages, Multi Source layouts. Finds the booth computer by itself.

## 1.1.0
- Pop-out panels open as their own windows (move them to another monitor); positions are remembered and restored.
- New Lower thirds (web page) panel for the switcher's browser input, with saved pages, media player choice and DSK on/off.
- Switcher menu: web page address and clearer media player settings.
- Typed text is kept when the switcher sends updates.

## 1.0.0
- First release: GoStream switching, recording, audio, PTZOptics cameras (focus, Move SE auto-tracking), Multi Source editor, multiview editor, switcher menu, changeable layout with pop-out panels, booth/remote/Android setup, demo mode.
