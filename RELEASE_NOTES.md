GoStream Remote 1.8.25 (test build, Windows)

**New in 1.8.25:** follow the same person on more than one camera at once, for different angles (close-ups for shorts). While a camera is following someone, press **Also follow them on** and pick another camera: it finds the same person there by how they look and follows them too.

**Fixed in 1.8.24:** Follow a person no longer goes to the Christmas tree: it only takes someone who clearly looks like the person you tapped, checked against how they looked when you picked them. It also loses people less: it takes a closer look around the person every picture, and when someone walking goes out of sight for a moment, the camera keeps turning with them before it holds the shot.

**Fixed in 1.8.23:** Follow a person no longer flings the camera away the moment you start it. It starts slowly, never goes faster than speed 10 on Normal, learns how far your camera turns at its zoom, and stops if it ever turns past the person. If the person finder can't run, the Follow window says so instead of following something that isn't a person.

**New in 1.8.22: Follow a person, rebuilt.** It now finds the actual people in the picture (a small AI person detector on the booth computer) and stays on the one you tap, on any PTZ camera, the Move SE included. When people cross or stand together and it can't tell who's who, it holds the shot instead of jumping to someone else, and after losing someone it waits for that same person. The camera moves like an operator would: at the person's walking speed, easing in and out, without hunting. In the Follow window the people it found are outlined; tap the one to follow.

**Fixed in 1.8.21:** the yellow "File not found" bar in Graphics can now be cleared. It says which graphics use the missing file (or that none do), **Show me** jumps to that graphic, and **Forget it** stops the app looking for the file. Nothing is deleted from the computer.

**New in 1.8.20:** Graphics opens in its own window. Run the switcher in the main window while you build and fire graphics in the other — put it on a second monitor if you have one. It remembers where you put it and reopens there next time. On a phone it still opens over the screen like before.

**Fixed in 1.8.19:** Follow a person finds the person again after losing them. If they go behind something (like the Christmas tree) and come out somewhere else, it now searches the whole picture for someone in their colours after about a second, and only locks on when it's a strong match, so it still won't jump to someone else. Bending down no longer loses them for long, and it remembers what they looked like when you picked them.

**Fixed in 1.8.18:** Follow a person on older PTZ cameras. Older cameras hardly move at the slowest speeds, so each camera now has a "Slowest speed that moves this camera" (3 to start) with Test buttons, and commands are sent at a pace older cameras keep up with. The Follow window has a log of what was sent and what the camera answered.

**New in 1.8.17:** Follow a person uses the camera's **live video** (RTSP), about 10 pictures a second, instead of still pictures. It tells people apart by their colours too, so someone walking in front doesn't take over, and it has safety stops: the camera stops turning if the video stalls, if what it follows reaches the edge of the shot, or if it isn't sure it still has the right person. Edit cameras: "Video for Follow a person" (live video by default, or still pictures), RTSP port (554) and stream (found by itself).

**Fixed in 1.8.16:** Follow a person now gets the camera's picture with the same network code as the Chrome browser, which your camera accepts, answering the camera's login the same way Chrome does.

**New in 1.8.15:** put your cameras in order. In Edit cameras, each camera has ▲ / ▼ to move it up or down; the PTZ Cameras buttons follow that order.

**Fixed in 1.8.14:** Follow a person asks the camera for its picture the way a web browser does (some PTZOptics cameras answered "400" otherwise), and shows the camera's own reason if it still refuses.

**Fixed in 1.8.13:** Follow a person finds the camera's picture by itself. PTZOptics models use different picture addresses, so the app now tries all the usual ones (with the camera's login) and remembers the one that works. If none do, it lists what the camera answered for each.

**Fixed in 1.8.12:** the Edit cameras list no longer jumps around while you use it, and removing a camera now asks first. Anything removed is kept under "Recently removed" so you can put it back. Saved lower-third pages and saved layouts also ask before they are deleted.

**Fixed in 1.8.11:** typing a camera's user name and password in Edit cameras no longer disappears while you type. Cameras that use the "Digest" kind of login now work with Follow a person too.

**Also in this test (from 1.8.10):**
- **Recordings works like File Explorer.** Open the switcher's drive one folder at a time (no more reading the whole drive and timing out), with an **ISO recordings** button that jumps straight to ISO_record.
- **Download whole folders.** Pick CC, CC_2 or a dated folder and it is copied with everything inside it, into a folder of the same name. Single files still work.
- **ISO channels fixed:** turning a channel on or off is now checked with the switcher, and the button only shows "Recording" when the switcher says so.
- **Follow a person:** the app follows the person you pick and keeps them in the middle of the shot, on any PTZ camera. No box on the video, it never jumps to someone else, and it holds the shot if it loses them. The Move SE's own tracking stays as a backup.
